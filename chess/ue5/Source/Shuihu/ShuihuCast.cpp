#include "ShuihuCast.h"

#include "GameFramework/Actor.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "RHI.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <string_view>
#include <vector>

// This part has no dependency on render state. The standalone test exercises
// the same decoder, two-link solver, surface deformation and weapon sockets as
// the game, with figures.js sampling the reference pose at arbitrary times.
namespace Shuihu::CastMotion
{
using Byte = std::uint8_t;
using Word = std::uint16_t;
using UInt = std::uint32_t;
constexpr float Pi = 3.14159265359f;
constexpr float Tau = 2 * Pi;

struct V
{
    float x = 0, y = 0, z = 0;
    V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
    V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
    V operator*(float s) const { return {x * s, y * s, z * s}; }
    float dot(V b) const { return x * b.x + y * b.y + z * b.z; }
    V cross(V b) const { return {y * b.z - z * b.y, z * b.x - x * b.z, x * b.y - y * b.x}; }
    float length() const { return std::sqrt(dot(*this)); }
    V unit() const
    {
        const float d = dot(*this);
        return d > 1e-16f ? *this * (1 / std::sqrt(d)) : V{0, 1, 0};
    }
};

struct Q
{
    V v{};
    float w = 1;
    Q inverse() const { return {v * (-1), w}; }
    Q unit() const
    {
        const float s = 1 / std::sqrt(v.dot(v) + w * w);
        return {v * s, w * s};
    }
    Q operator*(Q b) const { return {b.v * w + v * b.w + v.cross(b.v), w * b.w - v.dot(b.v)}; }
    V rotate(V p) const
    {
        const V t = v.cross(p) * 2;
        return p + t * w + v.cross(t);
    }
    static Q between(V a, V b)
    {
        const float d = 1 + a.dot(b);
        if (d < 1e-7f) return {(std::abs(a.x) > std::abs(a.z) ? V{-a.y, a.x, 0} : V{0, -a.z, a.y}).unit(), 0};
        return Q{a.cross(b), d}.unit();
    }
    Q slerp(Q b, float u) const
    {
        float d = v.dot(b.v) + w * b.w;
        if (d < 0)
        {
            b = {b.v * (-1), -b.w};
            d = -d;
        }
        float a0 = 1 - u, a1 = u;
        if (d < .9995f)
        {
            const float angle = std::acos(d), inv = 1 / std::sin(angle);
            a0 = std::sin(a0 * angle) * inv;
            a1 = std::sin(a1 * angle) * inv;
        }
        return Q{v * a0 + b.v * a1, w * a0 + b.w * a1}.unit();
    }
};

static Q rotX(float x)
{
    return {{std::sin(.5f * x), 0, 0}, std::cos(.5f * x)};
}
static Q rotY(float y)
{
    return {{0, std::sin(.5f * y), 0}, std::cos(.5f * y)};
}
static Q rotZ(float z)
{
    return {{0, 0, std::sin(.5f * z)}, std::cos(.5f * z)};
}
static Q xyz(float x, float y, float z)
{
    return rotX(x) * rotY(y) * rotZ(z);
}
static Q yxz(float x, float y, float z)
{
    return rotY(y) * rotX(x) * rotZ(z);
}

enum Joint : Byte
{
    World,
    Hips,
    Spine,
    Head,
    Locks,
    Hem,
    Cape,
    ThighR,
    ShinR,
    FootR,
    UpperArmR,
    ForearmR,
    PalmR,
    ThighL,
    ShinL,
    FootL,
    UpperArmL,
    ForearmL,
    PalmL,
    Shaft,
    Sling,
    Beard,
    Draw,
    Catch,
    Bolt,
    Lids,
    Brows,
    IndexR,
    FingersR,
    ThumbR,
    IndexL,
    FingersL,
    ThumbL,
    Tuft,
    TuftEnd,
    JointCount
};

enum Hero : Byte
{
    Oak,
    Arrow,
    Sage,
    Thorn,
    Knight,
    Solar,
    Lion,
    Halo,
    Frost,
    Tusk,
    Rime,
    Wolf,
    Ember,
    Forge,
    Falcon,
    Ash,
    Moon,
    Warden,
    Veil,
    Lyra,
    Fang,
    Shen,
    Swift,
    Page
};

constexpr std::string_view Names[] = {"oak",   "arrow",  "sage", "thorn", "knight", "solar", "lion",   "halo",
                                      "frost", "tusk",   "rime", "wolf",  "ember",  "forge", "falcon", "ash",
                                      "moon",  "warden", "veil", "lyra",  "fang",   "shen",  "swift",  "page"};

struct Local
{
    V p{};
    Q q{};
    V s{1, 1, 1};
};
using Bones = std::array<Local, JointCount>;

struct Segment
{
    Byte bone;
    V guard, tip;
};
struct Point
{
    V p, n;
    Byte links[4];
    float weights[4];
};
struct Paint
{
    Byte r, g, b, metal, rough, fire, ao;
    Byte material = 128;
};
static_assert(sizeof(Paint) == 8);

struct Reader
{
    const Byte *data;
    bool valid = true;
    template <typename T> T read()
    {
        T result;
        std::memcpy(&result, data, sizeof(T));
        data += sizeof(T);
        return result;
    }
    V vec()
    {
        V a{read<float>(), read<float>(), read<float>()};
        valid = valid && a.dot(a) < 100;
        return a;
    }
};

struct Rig
{
    Hero hero{};
    bool guard = false, magic = false, detail = false, adult = false;
    float scale = 1;
    Bones bind{}, source{};
    V origins[JointCount]{};
    Byte count = 0, edges = 0;
    Byte order[JointCount]{}, parents[JointCount]{};
    bool has[JointCount]{};
    Segment sockets[2]{};
    std::vector<Point> points;
    std::vector<Paint> paint;
    std::vector<UInt> indices;

    // The two exact byte-count checks bound every subsequent fixed-size read.
    bool load(const Byte *bytes, size_t size, std::string_view id)
    {
        if (size < 28) return false;
        adult = std::memcmp(bytes, "FL05", 4) == 0 || std::memcmp(bytes, "FL06", 4) == 0;
        detail = std::memcmp(bytes, "FL04", 4) == 0 || std::memcmp(bytes, "FL06", 4) == 0;
        if (!adult && !detail && std::memcmp(bytes, "FL03", 4) != 0) return false;
        Reader r{bytes + 12};
        const Byte index = r.read<Byte>(), role = r.read<Byte>();
        if (index >= std::size(Names) || Names[index] != id || std::memcmp(bytes + 4, id.data(), id.size()) != 0 ||
            bytes[4 + id.size()] != 0)
            return false;
        hero = static_cast<Hero>(index);
        guard = role == 1;
        magic = role == 2;
        count = r.read<Byte>();
        edges = r.read<Byte>();
        const UInt vertices = r.read<UInt>(), indexCount = r.read<UInt>();
        scale = r.read<float>();
        const UInt indexSize = detail ? 4u : 2u;
        if (count < 19 || count > JointCount || edges < 1 || edges > 2 || vertices == 0 ||
            vertices > (detail ? 262144u : 65535u) || indexCount == 0 ||
            indexCount > (detail ? 1572864u : 210000u) || indexCount % 3 || !(scale > .1f && scale < 4.f) ||
            size != 28u + count * (adult ? 26u : 14u) + edges * 25u + vertices * (adult ? 38u : 37u) + indexCount * indexSize)
            return false;

        for (int i = 0; i < count; ++i)
        {
            const Byte k = r.read<Byte>(), parent = r.read<Byte>();
            if (k >= JointCount || has[k] ||
                (i == 0 ? k != World || parent != 255 : parent >= JointCount || !has[parent]))
                return false;
            order[i] = k;
            has[k] = true;
            parents[k] = parent;
            bind[k].p = r.vec();
            source[k].p = adult ? r.vec() : bind[k].p;
            origins[k] = i ? origins[parent] + bind[k].p : bind[k].p;
        }
        for (int k = World; k <= PalmL; ++k)
            if (!has[k]) return false;
        if (has[Lids] != detail || has[Brows] != detail) return false;
        for (int i = 0; i < edges; ++i)
        {
            sockets[i] = {r.read<Byte>(), r.vec(), r.vec()};
            if (sockets[i].bone >= JointCount || !has[sockets[i].bone]) return false;
        }
        points.resize(vertices);
        paint.resize(vertices);
        for (UInt i = 0; i < vertices; ++i)
        {
            Point &point = points[i];
            point.p = r.vec();
            constexpr float snorm = 1.f / 32767;
            point.n = {r.read<std::int16_t>() * snorm, r.read<std::int16_t>() * snorm,
                       r.read<std::int16_t>() * snorm};
            std::memcpy(&paint[i], r.data, 7);
            r.data += 7;
            paint[i].material = adult ? r.read<Byte>() : 128;
            for (Byte &bone : point.links)
            {
                bone = r.read<Byte>();
                if (bone >= JointCount || !has[bone]) return false;
            }
            UInt sum = 0, previous = 65535;
            for (float &weight : point.weights)
            {
                const UInt quantized = r.read<Word>();
                if (quantized > previous + 2 || (previous == 0 && quantized)) return false;
                weight = static_cast<float>(quantized) * (1.f / 65535);
                previous = quantized;
                sum += quantized;
            }
            if (sum != 65535) return false;
        }
        indices.resize(indexCount);
        for (UInt &v : indices)
        {
            v = detail ? r.read<UInt>() : r.read<Word>();
            if (v >= vertices) return false;
        }
        return r.valid;
    }
};

static float lerp(float a, float b, float t)
{
    return a + (b - a) * t;
}
static V lerp(V a, V b, float t)
{
    return a + (b - a) * t;
}
static float clamp(float x)
{
    return std::clamp(x, 0.f, 1.f);
}
static float sq(float x)
{
    return x * x;
}
static float smooth(float x)
{
    x = clamp(x);
    return x * x * (3 - 2 * x);
}
static float weight(float u, float rise, float top, float fall)
{
    return smooth((u - rise) / (top - rise)) * smooth((fall - u) / (fall - top));
}
static float settle(float u, float from, float to)
{
    const float x = clamp((u - from) / (to - from));
    return x * x * x * (10 + x * (6 * x - 15));
}
static float hold(float u, float start, float ready, float leave, float end)
{
    return settle(u, start, ready) * settle(u, end, leave);
}
static float limitReach(float p, float maxReach, float soft)
{
    const float r = std::max(0.f, soft - std::abs(p - maxReach));
    return std::min(p, maxReach) - r * r / (4 * soft);
}
static float recoil(float u)
{
    return .612f * weight(u, .398f, .508f, .694f) - .251f * weight(u, .566f, .724f, .976f);
}

// Constrain the palms in thorax space *after* blending torso, arm and shaft
// motion. Interpolating endpoints independently would slide along the grip.
static void solveGrip(Bones &bones, bool left, V target, Q rotation, float draw = 0, bool longArm = false)
{
    Local &arm = bones[left ? UpperArmL : UpperArmR];
    Local &elbow = bones[left ? ForearmL : ForearmR];
    Local &palm = bones[left ? PalmL : PalmR];
    const float l = -elbow.p.y, m = -palm.p.y;
    V line = target - arm.p;
    V offset = longArm ? V{left ? .79f : -.79f, -1, -.59f} : V{left ? .86f : -.86f, -1, -.54f};
    V fromUpper{}, fromLower{};
    if (draw > 0)
    {
        fromUpper = arm.q.rotate(elbow.p);
        fromLower = (arm.q * elbow.q).rotate(palm.p);
        line = lerp(fromUpper + fromLower, line, draw);
        offset = lerp(fromUpper, {.119f, -.103f, .17f}, draw);
    }
    const float d = std::max(1e-6f, draw > 0 ? limitReach(line.length(), .446f, .051f) : line.length());
    line = line.unit();
    const float run = (d * d + l * l - m * m) / (2 * d);
    offset = (offset - line * offset.dot(line)).unit();
    const V upper = line * run + offset * std::sqrt(std::max(0.f, l * l - run * run));
    const V lower = (line * d - upper).unit();
    constexpr V down{0, -1, 0};
    const Q aim = draw > 0 ? Q::between(fromUpper.unit(), upper.unit()) * arm.q : Q::between(down, upper.unit());
    const Q bend = draw > 0 ? Q::between(fromLower.unit(), lower) * arm.q * elbow.q : Q::between(down, lower);
    palm.q = bend.inverse() * rotation;
    arm.q = aim;
    elbow.q = aim.inverse() * bend;
}

static V hand(const Bones &j, bool left)
{
    const Local &upper = j[left ? UpperArmL : UpperArmR];
    const Local &lower = j[left ? ForearmL : ForearmR];
    return upper.q.rotate(lower.q.rotate(j[left ? PalmL : PalmR].p) + lower.p) + upper.p;
}

// These smaller joints are present only on the inspection rigs. Every
// response is a function of the source timeline, including the lag in the
// horsehair. Scrubbing or playing at half speed must give the same pose.
static void detailAction(const Rig &rig, Bones &j, float u, bool special, float active, float wave)
{
    if (!rig.has[IndexR]) return;
    const auto pulse = [u, active](float start, float peak, float end)
    {
        return weight(u, start, peak, end) * active;
    };
    if (rig.hero == Wolf)
    {
        const float chamber = pulse(.012f, .219f, .383f);
        const float thrust = pulse(.274f, .477f, .682f);
        const float returnGrip = pulse(.586f, .779f, .986f);
        const float front = .097f * chamber - .046f * thrust + .073f * returnGrip;
        const float rear = -.054f * chamber + .094f * thrust + .041f * returnGrip;
        j[IndexR].q = rotY(-front);
        j[FingersR].q = rotY(-front * .74f);
        j[ThumbR].q = rotY(.69f * front);
        j[IndexL].q = rotY(rear);
        j[FingersL].q = rotY(.82f * rear);
        j[ThumbL].q = rotY(-.61f * rear);

        // Broaden the last part of the arc past the lead boot. Keep the
        // original .45 impact and both hand stations on a single rigid pole.
        const float yaw = -.075f * chamber + (special ? .237f : .184f) * thrust - .059f * returnGrip;
        if (yaw != 0 || thrust != 0)
        {
            Local &shaft = j[Shaft];
            shaft.q = rotY(yaw) * rotX(-.052f * thrust) * shaft.q;
            const V direction = shaft.q.rotate({0, 1, 0});
            for (const float side : {-1.f, 1.f})
            {
                const V grip = shaft.p - direction * (side * .184f) - j[side < 0 ? UpperArmR : UpperArmL].p;
                const float reach = std::sqrt(std::max(0.f, sq(.462f) - sq(grip.x) - sq(grip.y)));
                shaft.p.z = limitReach(shaft.p.z, reach + side * .184f * direction.z, .004f);
            }
            solveGrip(j, false, shaft.p + direction * .184f, shaft.q);
            solveGrip(j, true, shaft.p - direction * .184f, shaft.q);
        }
        // The outer fibres reverse later than the bundle tied at the ferrule.
        const float root = -.24f * pulse(.071f, .263f, .393f) + .46f * pulse(.249f, .416f, .571f)
                         - .32f * pulse(.458f, .618f, .795f) + .15f * pulse(.682f, .831f, .986f);
        const float tip = -.19f * pulse(.103f, .302f, .426f) + .38f * pulse(.287f, .459f, .615f)
                        - .28f * pulse(.517f, .674f, .841f) + .125f * pulse(.739f, .874f, 1);
        j[Tuft].q = rotZ(root + .036f * wave) * rotX(-.17f * thrust + .08f * chamber);
        j[TuftEnd].q = rotZ(tip + .045f * wave) * rotX(-.14f * pulse(.349f, .541f, .774f));
        j[Brows].p.y -= .0018f * chamber;
        j[Brows].s.x -= .012f * thrust;
    }
    else if (rig.hero == Moon)
    {
        // Cock the trigger finger while the right wrist levels the crossbow.
        // The string, wrist and forearm recover in that order after release.
        const float waiting = pulse(.025f, .284f, .427f);
        const float press = pulse(.345f, .45f, .549f);
        const float kick = pulse(.45f, .528f, .663f);
        const float quiet = pulse(.591f, .732f, .947f);
        const float load = pulse(.659f, .817f, .997f);
        j[IndexR].q = rotY(-.276f * waiting + .066f * press - .156f * load) * rotZ(.068f * waiting);
        j[FingersR].q = rotY(.033f * press - .047f * load);
        j[ThumbR].q = rotY(.093f * waiting - .051f * press);
        j[IndexL].q = rotY(.186f * waiting - .117f * kick + .125f * load);
        j[FingersL].q = rotY(.129f * waiting - .18f * kick + .156f * load);
        j[ThumbL].q = rotY(-.067f * waiting + .096f * kick - .081f * load);
        j[Catch].p.z += .019f * pulse(.45f, .48f, .521f) - .009f * pulse(.499f, .542f, .609f);
        j[PalmR].q = j[PalmR].q * rotX((special ? -.084f : -.056f) * kick + .041f * quiet);
        j[ForearmR].q = j[ForearmR].q * rotX(-.057f * pulse(.478f, .584f, .742f) + .026f * quiet);
        j[ForearmL].q = j[ForearmL].q * rotX(.067f * waiting - .139f * load);
        j[Brows].q = rotZ(.024f * waiting - .022f * quiet);
        j[Brows].p.y += .0021f * quiet;
    }
    else
    {
        const float raise = pulse(.055f, .22f, .372f), press = pulse(.205f, .45f, .62f);
        const float loose = pulse(.491f, .65f, .954f);
        const float curl = .049f * raise - .089f * press + .037f * loose;
        const float off = rig.has[Draw] ? .32f * pulse(.391f, .459f, .65f) - .067f * raise :
                          .086f * press - .045f * loose;
        j[IndexR].q = rotY(-curl);
        j[FingersR].q = rotY(-.74f * curl);
        j[ThumbR].q = rotY(.52f * curl);
        j[IndexL].q = rotY(off);
        j[FingersL].q = rotY(.71f * off);
        j[ThumbL].q = rotY(-.62f * off);
        j[Brows].p.y -= .0015f * press;
        j[Brows].q = rotZ(.015f * raise - .013f * loose);
    }
}

enum class GripStyle : Byte { Free, Crossbow, Blade, Axe, Vessel, Bow, Banner, Scroll };

static void carryArm(Bones &j, bool left, float amount, float wave, GripStyle style)
{
    struct Rest { float Spread, Flex, Pitch, Yaw, Tilt; };
    constexpr Rest grips[] = {
        {.201f,-.223f,1.398f,-.013f,.618f}, {.218f,-.193f,1.403f,.142f,.119f},
        {.276f,-.282f,2.49f,.238f,-.091f}, {.286f,-.34f,2.493f,.442f,.178f},
        {.315f,-.37f,.066f,.344f,-.028f}, {.351f,-.594f,.218f,.311f,.052f},
        {.313f,-.626f,-.081f,.748f,-.058f}, {.26f,-.524f,1.33f,.61f,-.076f}
    };
    const Rest &grip = grips[static_cast<Byte>(style)];
    const float side = left ? 1.f : -1.f;
    Local &arm = j[left ? UpperArmL : UpperArmR];
    Local &elbow = j[left ? ForearmL : ForearmR];
    Local &palm = j[left ? PalmL : PalmR];
    const Q upper = rotZ(side * (grip.Spread + .014f * wave)) * rotX(.059f + .022f * wave * side);
    const Q lower = rotX(grip.Flex + .021f * wave);
    arm.q = arm.q.slerp(upper, amount);
    elbow.q = elbow.q.slerp(lower, amount);
    const Q wrist = rotX(grip.Pitch) * rotY(side * grip.Yaw) * rotZ(side * grip.Tilt);
    palm.q = palm.q.slerp((upper * lower).inverse() * wrist, amount);
    if (style == GripStyle::Free)
    {
        j[left ? IndexL : IndexR].q = j[left ? IndexL : IndexR].q * rotY(side * .051f * amount);
        j[left ? FingersL : FingersR].q = j[left ? FingersL : FingersR].q * rotY(side * .039f * amount);
        j[left ? ThumbL : ThumbR].q = j[left ? ThumbL : ThumbR].q * rotY(-side * .062f * amount);
    }
}

// Balance props in the inspection pose without changing the authored swing.
// Solve held props from the shoulder and the nock from both posed hands.
static void carryProps(const Rig &rig, Bones &j, float carry, float wave, float u, float active)
{
    const Hero id = rig.hero;
    const bool dual = id == Thorn || id == Ash || id == Swift || id == Tusk || id == Frost;
    const bool spare = id == Sage || id == Lyra || id == Solar || id == Falcon;
    carryArm(j, true, carry, wave, dual ? GripStyle::Blade : id == Forge ? GripStyle::Axe :
             spare ? GripStyle::Vessel : id == Fang ? GripStyle::Banner : GripStyle::Free);
    // A changing grip uses the existing three phalanx channels for the
    // signed transverse and longitudinal excursion of each skin vertex.
    if (rig.has[IndexL] && ((rig.has[Shaft] && id != Oak) || rig.has[Draw]))
    {
        j[IndexL].p = j[IndexL].p + V{-.205f, 0, -.048f} * carry;
        j[ThumbL].p = j[ThumbL].p + V{.205f, 0, -.048f} * carry;
        j[FingersL].p.z += .202f * carry;
    }
    if (rig.has[Shaft]) return;
    if (id == Solar || id == Halo || id == Ember)
    {
        V target = id == Solar ? V{-.171f, -.335f, .319f} : id == Halo ? V{-.347f, -.302f, .334f} :
                   V{-.345f, -.109f, .330f};
        target.y += j[UpperArmR].p.y + .011f * wave;
        const Q aim = id == Solar ? rotX(.187f) * rotY(-.432f) * rotZ(.255f) :
                      id == Halo ? rotX(.055f) * rotY(.558f) * rotZ(.024f) :
                      rotX(-.207f) * rotY(-.314f) * rotZ(.106f);
        const Q shoulder = j[UpperArmR].q, elbow = j[ForearmR].q, palm = j[PalmR].q;
        solveGrip(j, false, target, aim, 0, true);
        j[UpperArmR].q = shoulder.slerp(j[UpperArmR].q, carry);
        j[ForearmR].q = elbow.slerp(j[ForearmR].q, carry);
        j[PalmR].q = palm.slerp(j[PalmR].q, carry);
    }
    else
        carryArm(j, false, carry, wave, rig.has[Draw] ? GripStyle::Bow : id == Moon ? GripStyle::Crossbow :
                 id == Forge ? GripStyle::Axe : (id == Shen || id == Falcon) ? GripStyle::Scroll : GripStyle::Blade);
    if (rig.has[Draw])
    {
        const Q frame = j[UpperArmR].q * j[ForearmR].q * j[PalmR].q;
        const V nock = frame.inverse().rotate(hand(j, true) - hand(j, false));
        j[Draw].p = lerp(j[Draw].p, nock, hold(u, .198f, .284f, .391f, .45f) * active);
    }
    // Hua Rong carries the bow in his left hand. Mesh winding is corrected
    // in export. The reflection follows the quiver, string and trail sockets.
    if (id == Rime)
    {
        j[Hips].p.x *= -1;
        j[Hips].s.x *= -1;
        j[Hips].q.v.y *= -1;
        j[Hips].q.v.z *= -1;
    }
}

// In the inspection drawing the knees are almost straight, with weight on
// both heels. Interpolate ankle targets first, then solve the knees. Blending
// the joint angles alone lets the soles skate as the hero starts an attack.
static void riseToGuard(Bones &j, const FPose &pose, float carry, float wave)
{
    const float stand = carry * (1 - smooth(pose.Walk / .15f)) * (1 - smooth(pose.Air / .2f)) *
                        (1 - smooth(pose.Land / .27f)) * settle(pose.Dead, .038f, 0);
    if (stand <= 0) return;
    Local &hip = j[Hips];
    const Local original = hip;
    const float thigh = -j[ShinL].p.y, shin = -j[FootL].p.y;
    const float length = std::hypot(thigh, j[ShinL].p.z), lower = std::hypot(shin, j[FootL].p.z);
    const float height = .075f - j[ThighL].p.y + std::sqrt(sq(length + lower - .005f) - sq(.071f) - sq(.031f));
    hip.p = lerp(hip.p, {.005f * wave, height + .0026f * wave, 0}, stand);
    hip.q = hip.q.slerp(Q{}, stand);
    j[Spine].q = j[Spine].q.slerp(rotY(.014f * wave) * rotX(.007f - .005f * wave), stand * .91f);
    for (const float side : {-1.f, 1.f})
    {
        Local &leg = j[side < 0 ? ThighR : ThighL];
        Local &knee = j[side < 0 ? ShinR : ShinL];
        Local &foot = j[side < 0 ? FootR : FootL];
        const V old = original.q.rotate(leg.q.rotate(knee.q.rotate(foot.p) + knee.p) + leg.p) + original.p;
        const Q rot = original.q * leg.q * knee.q * foot.q;
        const V target = lerp(old, {leg.p.x + side * .070f, .075f, side * .031f}, stand);
        const V q = hip.q.inverse().rotate(target - hip.p) - leg.p;
        const float bend = std::acos(std::clamp((q.dot(q) - sq(length) - sq(lower)) / (2 * length * lower), -1.f, 1.f));
        const float pitch = -std::atan2(q.z, std::hypot(q.x, q.y)) -
                            std::atan2(lower * std::sin(bend), length + lower * std::cos(bend));
        const float bias = std::atan2(knee.p.z, thigh), tilt = std::atan2(-foot.p.z, shin);
        leg.q = rotZ(std::atan2(q.x, -q.y)) * rotX(pitch + bias);
        knee.q = rotX(bend - bias - tilt);
        foot.q = (hip.q * leg.q * knee.q).inverse() * rot.slerp(rotY(side * .128f), stand);
    }
}

// Solve the action on its source rest skeleton first. Transfer local rotations
// to the adult bind pose, scale pelvis travel to the actual legs and solve
// physical contacts on the new skeleton. The two LODs share these landmarks.
static void adultMotion(const Rig &rig, const FPose &pose, Bones &j, float u, float alive)
{
    const float wave = std::sin(pose.Time * 2.64f + pose.Seed * 6.28f);
    // Leave the standing pose before the dual-axe spin crosses a half turn.
    const float ready = rig.hero == Forge && pose.Cast >= 0 ? .189f : .323f;
    const float work = hold(u, .007f, ready, .629f, .995f) * clamp(pose.ActionWeight);
    const float carry = clamp((1 - work) * (1 - .927f * clamp(pose.Walk)) * (1 - .71f * clamp(pose.Hit)) *
                              (1 - clamp(pose.Win)) * (1 - .88f * clamp(pose.Chain)) * settle(pose.Dead, .237f, 0));
    const float leg = -rig.bind[ShinR].p.y / .348f;
    V &pelvis = j[Hips].p;
    pelvis = {.936f * pelvis.x, .075f + leg * (pelvis.y - .09f), pelvis.z * leg};
    for (int i = 0; i < rig.count; ++i)
    {
        const Byte k = rig.order[i];
        if (k == Hips || k == Shaft) continue;
        V &v = j[k].p;
        if (k == Bolt || k == Catch)
            v = {v.x * .385f, v.y * .65f, v.z * .717f};
        else if (k == Brows)
            v = v * .654f;
        else if (k == Sling)
            v = rig.bind[k].p + V{0, 0, .854f * (v.z + .248f)};
        else v = rig.bind[k].p;
    }
    if (!rig.detail) j[Head].q = j[Head].q * rotX(.278f * alive);
    riseToGuard(j, pose, carry, wave);
    carryProps(rig, j, carry, wave, u, alive * clamp(pose.ActionWeight) * settle(pose.Dead, .484f, .042f));
    if (!rig.has[Shaft]) return;
    const Hero id = rig.hero;
    const float length = id == Oak ? 1.100f : id == Knight ? .985f : id == Lion ? .942f :
                         id == Wolf ? .868f : id == Warden ? .936f : .933f;
    const float foot = id == Oak ? .715f : .877f;
    const float tip = id == Oak ? 1.004f : id == Knight ? 1.197f : id == Lion ? 1.060f :
                      id == Wolf ? 1.362f : 1.201f;
    const float x = j[UpperArmR].p.x - (id == Oak ? .173f : id == Warden ? .148f : .118f);
    const Q body = j[Hips].q * j[Spine].q, inverse = body.inverse();
    const V origin = j[Hips].q.rotate(j[Spine].p) + pelvis;
    const V lift = inverse.rotate({0, 1, 0});
    const V stand = V{-.018f + .012f * wave, 1, .028f}.unit();
    const V rest = inverse.rotate(V{x, .012f, id == Oak ? .287f : .236f} + stand * (foot * length) - origin);
    Local &shaft = j[Shaft];
    V &center = shaft.p;
    center = lerp({center.x * 1.084f, center.y * 1.27f, center.z * 1.267f}, rest, carry);
    center.z += .42f * carry * (1 - carry);
    shaft.q = shaft.q.slerp(inverse * Q::between({0, 1, 0}, stand), carry);
    const V dir = shaft.q.rotate({0, 1, 0});
    const float right = lerp(.184f * length, id == Oak ? .492f : .441f, carry), left = -.184f * length;
    const float catchPole = id == Oak ? 0 : 1 - smooth((carry - .011f) / .435f);
    const float limit = -j[ForearmR].p.y - j[PalmR].p.y - .004f;
    const float floor = .010f - std::min(-foot * length * dir.dot(lift), tip * length * dir.dot(lift));
    // The shaft owns both grips. Alternate the two reach limits and the
    // ferrule clearance while the free hand is coming across the chest.
    for (int i = 0; i < 6; ++i)
    {
        for (const bool offHand : {true, false})
        {
            const V v = center + dir * (offHand ? left : right) - j[offHand ? UpperArmL : UpperArmR].p;
            const float dist = v.length();
            if (dist > limit) center = center + v * ((limit / dist - 1) * (offHand ? catchPole : 1));
        }
        const float y = origin.y + center.dot(lift);
        if (y < floor) center = center + lift * ((floor - y) * alive);
    }
    solveGrip(j, false, center + dir * right, shaft.q, 0, true);
    if (catchPole > 0)
    {
        const Q shoulder = j[UpperArmL].q, elbow = j[ForearmL].q, palm = j[PalmL].q;
        solveGrip(j, true, center + dir * left, shaft.q, 0, true);
        j[UpperArmL].q = shoulder.slerp(j[UpperArmL].q, catchPole);
        j[ForearmL].q = elbow.slerp(j[ForearmL].q, catchPole);
        j[PalmL].q = palm.slerp(j[PalmL].q, catchPole);
    }
}

static void animate(const Rig &rig, const FPose &pose, Bones &j)
{
    j = rig.source;
    const Hero id = rig.hero;
    const bool bow = id == Arrow || id == Rime, pole = rig.has[Shaft], magic = rig.magic;
    const bool spear = id == Wolf, thrust = spear || id == Warden || id == Lion;
    const bool crossbow = id == Moon, cannon = id == Ember, shooter = bow || crossbow || cannon;
    const bool robe = id == Halo || id == Solar || id == Lyra || id == Frost || id == Rime;
    const bool twin = id == Thorn || id == Ash || id == Swift, heavy = id == Tusk || id == Forge;
    const bool dual = twin || heavy || id == Fang || id == Veil, blade = id == Frost || id == Sage || dual;
    const float floorHeight = id == Oak ? .242f : .230f;
    const float stride = rig.guard ? .344f : magic ? .339f : .35f;
    const float time = pose.Time, seed = pose.Seed, phase = pose.StridePhase;
    const float attack = pose.Attack, cast = pose.Cast, dead = pose.Dead;
    const float hitBack = pose.HitBack, hitSide = pose.HitSide;
    const float exchange = pose.Exchange, cutPhase = pose.CutPhase;
    float hit = pose.Hit, hitLag = pose.HitLag, win = pose.Win, walk = pose.Walk;
    float air = pose.Air, land = pose.Land, turn = pose.Turn;
    float chain = pose.Chain, actionWeight = pose.ActionWeight;

    // Absolute-time sampling supports pauses, seeking and replay speed changes.
    // The chest takes the blow, the knees yield, then the weight rolls
    // onto the back. The head and loose cloth settle after contact.
    const float reel = weight(dead, 0, .135f, .36f);
    const float buckle = weight(dead, .022f, .291f, .636f);
    const float fall = smooth((dead - .092f) / .786f), alive = 1 - fall;
    const float footing = settle(dead, .35f, .009f);
    const float roll = weight(dead, .365f, .622f, .85f);
    const float thud = weight(dead, .799f, .906f, 1);
    const float offset = seed * 6.28f + static_cast<float>(id) * .831f, t = time + offset;
    const float beat = std::sin(phase), stepRate = std::cos(phase);
    walk = clamp(walk) * footing;
    hit = clamp(hit) * alive;
    win = clamp(win) * alive;
    air = clamp(air) * footing;
    land = clamp(land) * footing;
    turn = std::max(-1.f, std::min(1.f, turn)) * footing;
    chain = clamp(chain) * footing;
    actionWeight = clamp(actionWeight);
    hitLag = clamp(hitLag) * alive;
    // Keep idle, walking and victory cyclic at their own authored periods.
    const float breath = lerp(lerp(std::sin(t * 2.64f), std::sin(phase + .53f), walk), std::sin(t * 8), win) * alive;
    const float wave = lerp(lerp(std::sin(time * 2.64f + offset * 3.14f), std::sin(phase - .82f), walk),
                            std::sin(t * 8 + .82f), win) *
                       alive;
    const float u = cast >= 0 ? cast : attack;
    const bool special = cast >= 0;
    // A blow may interrupt a cast. Let the arms finish their momentum
    // after the knees give way, then stop driving the cape into the floor.
    const float releaseArm = dead > 0 ? settle(dead, .484f, .042f) : 1;
    // A cancelled wind-up loses weight at the joints, before either IK
    // solve. Don't play the swing backwards or pull the hands off a shaft.
    const float active = alive * releaseArm * actionWeight, step = footing * actionWeight;
    const float sight = shooter ? hold(u, .098f, .411f, .486f, .956f) * active : 0;
    const float cock = shooter ? weight(u, 0, .198f, .411f) * active : 0;
    const float kick = shooter ? weight(u, .45f, .561f, .772f) * active : 0;
    const float prep = weight(u, 0, .207f, .459f) * active * (special ? 1 : .844f);
    const float strike = weight(u, .143f, .487f, .989f) * active;
    const float follow = weight(u, .373f, .646f, 1) * active;
    const float gather = weight(u, .512f, .741f, 1) * active;
    // Keep the same guard as the outgoing arm relinquishes control and the
    // next attack takes over. It also spans a short gap with no action.
    const float transition = 1 - hold(u, .01f, .296f, .474f, .983f) * actionWeight;
    const float ready = chain * transition, pass = exchange * transition * footing;
    const float inhale =
        std::sin((time + seed * 6.28f) * 2.64f) * (1 - walk) * (1 - win) * footing * (1 - .8f * strike);
    const float spell = cast >= 0 ? strike : 0;
    const float invoke = magic && special ? weight(u, .039f, .322f, .606f) * active : 0;
    const float release = magic && special ? hold(u, .257f, .466f, .527f, .875f) * active : 0;
    const float finish = magic && special ? weight(u, .438f, .677f, .968f) * active : 0;
    const float cheer = win * (.87f + .13f * std::sin(t * 8));
    const float leap = win * sq(std::max(0.f, std::sin(t * 8))) * .14f;
    const float ward = (rig.guard) ? spell : 0;
    // Once Li Kui's momentum carries the axes past a half turn, complete
    // the pivot. Use the frozen interruption phase plus a little coast,
    // so the chosen rest angle cannot flip partway through the fade.
    const float spin =
        id == Forge && special && actionWeight > 0
            ? Tau * lerp(cutPhase + .032f > .2645f ? 1.f : 0.f, smooth((u - .014f) / .501f), actionWeight)
            : 0;
    const float reach = magic || shooter ? .076f : dual ? .242f : spear && special ? .299f : .226f;
    const float sweep = spear    ? -(special ? .389f : .206f) * prep + .761f * strike + .111f * follow
                        : thrust ? -.315f * prep + .774f * strike + .146f * follow
                        : id == Knight
                            ? -.671f * prep + 1.023f * strike + .574f * follow + .164f * ready - .131f * pass
                        : id == Page   ? -.434f * prep + .736f * strike + .292f * follow
                        : id == Oak    ? -.453f * prep + 1.052f * strike + .216f * follow
                        : crossbow     ? -.305f * cock + .284f * sight - .116f * kick + .161f * follow
                        : cannon       ? -.248f * cock + .351f * sight - .244f * kick + .066f * follow
                        : id == Falcon ? -.754f * prep + .523f * strike + .487f * follow
                        : twin         ? -(special ? .456f : .287f) * prep + .348f * strike - .315f * follow
                        : heavy ? -(id == Forge && special ? .192f : .47f) * prep + .345f * strike - .122f * follow
                                : (bow    ? .586f
                                   : dual ? -.69f
                                          : -.45f) *
                                          prep +
                                      (bow ? .48f : .39f) * strike + .24f * follow;
    // The hip commits before the hand. The front boot plants while the
    // arm is accelerating; the back boot bears the initial weight transfer.
    const float load = weight(u, 0, .166f, .395f) * step;
    const float transfer = weight(u, .088f, .408f, .949f) * step;
    const float stepIn = hold(u, .081f, .389f, .562f, .984f) * step;
    const float plant = weight(u, .304f, .467f, .728f) * step;
    const float impact = recoil(u) * active;
    // A braced or kneeling fighter can still flinch in the face and hands
    // without taking the full standing knockback a second time.
    const float resolve = (1 - .724f * hold(u, 0, .201f, .539f, .951f) * actionWeight) * (1 - .731f * buckle);
    const float stagger = hit * resolve, echo = hitLag * resolve;
    const float back = stagger * hitBack, side = stagger * hitSide;
    const float brace = .068f * back + .067f * buckle;
    const float drive = (shooter ? (.064f * sight - (cannon ? .097f : .046f) * kick) * footing - .048f * load
                                 : reach * transfer - .073f * load - .019f * impact * footing) -
                        brace + .037f * walk + .046f * air + .047f * ready - .031f * pass + .032f * land;
    const float spread = rig.guard || dual ? .121f : .079f;
    const float pressure = shooter ? (special ? .563f : .272f) : special ? 1 : .72f;
    const float tilt =
        .036f * stagger - .11f * side + .041f * stepRate * walk - .051f * load + .042f * plant - .044f * turn;
    const float sway = .011f * breath - .049f * stepRate * walk - .053f * load + .055f * transfer + .06f * side +
                       .025f * turn - .021f * ready - .026f * pass + .019f * gather * footing;
    float depth = .729f - (dual ? .04f : 0) + .009f * inhale - .084f * load - .061f * stagger -
                  .076f * plant * pressure - .119f * buckle - (.084f - .046f * stepRate * stepRate) * walk -
                  .046f * air - .113f * land - .055f * ready;
    // Landing and winding up may coincide. The knees share the available
    // bend. Dai Zong's long streamers need a little more clearance.
    depth = -limitReach(-depth, id == Shen ? -.624f : dual ? -.578f : -.596f, .024f);
    // The pelvis starts unwinding before the chest, then turns back under
    // the receding weapon. Counter-rotate it briefly when changing heading.
    const float wind = (turn * .151f + .071f * air) * (1 - .73f * strike);
    const float hipYaw = .37f * sweep * footing - .083f * load + .139f * (transfer - strike * footing) -
                         .059f * gather * footing - .075f * ready - .043f * pass + .119f * walk * beat - wind -
                         .085f * side;
    const Q stance = yxz(0, hipYaw, tilt), unwind = stance.inverse();
    V ankles[2];
    // Pick up the trailing heel before it comes forward and land after
    // the foot has begun moving back. The stance travels almost linearly
    // relative to the hip, the airborne leg covers more ground in less time.
    const float lift = walk * (1.638f - .638f * walk);
    for (const float s : {-1.f, 1.f})
    {
        const bool front = s > 0;
        const Local &leg = j[front ? ThighL : ThighR];
        const float swing = std::max(0.f, (s * stepRate + .417f) / 1.417f);
        const float strideZ =
            s * stride * beat * (1 + .304f * s * stepRate + .118f * stepRate * stepRate * (1 - .565f * s * stepRate));
        // At the ends of a run the trailing foot steps under the body.
        // Clear the toe before blending its horizontal reach back to rest.
        const float rear = std::max(0.f, -s * beat);
        const float tuck = walk * (1 - walk) * rear * rear * smooth((s * stepRate + .46f) / .52f);
        const float lunge = front ? reach * 1.232f * stepIn - .045f * load : 0;
        const float rise = front ? ((magic || shooter ? .059f : .091f) * weight(u, 0, .207f, .407f) +
                                    .062f * weight(u, .545f, .747f, .994f)) *
                                       step
                                 : 0;
        V &ankle = ankles[front ? 1 : 0];
        // Plan the sole on the ground plane before undoing pelvis rotation.
        // The stance leg is independent of the swing of the upper body.
        ankle = {leg.p.x + s * spread - sway - s * .034f * walk,
                 .09f + .164f * lift * swing * swing * (1 - .173f * s * beat) + .171f * tuck + rise * (1 - walk) +
                     (front ? .148f : .076f) * air,
                 lerp(lerp(s * .074f + lunge, strideZ, walk + .238f * tuck), front ? .241f : -.217f, air) - drive};
        ankle = ankle - stance.rotate(leg.p);
        depth = limitReach(depth, ankle.y + std::sqrt(std::max(.01f, sq(.672f) - sq(ankle.x) - sq(ankle.z))), .029f);
    }
    j[Hips].p = {sway,
                 (depth + leap) * std::cos(fall * Pi * .5f) + floorHeight * fall +
                     (.043f + .035f * buckle + (dual ? .022f : 0)) * std::sin(fall * Pi) - .041f * roll +
                     .009f * thud,
                 drive - .165f * fall};
    if (spin != 0)
    {
        // Pivot Li Kui's weight on the right boot during his full turn.
        const float x = j[ThighR].p.x - spread, z = -.074f, c = std::cos(spin), s = std::sin(spin);
        j[Hips].p.x = x + (sway - x) * c + (drive - z) * s;
        j[Hips].p.z = z + (drive - z) * c - (sway - x) * s - .165f * fall;
    }
    j[Hips].q = yxz(-1.51f * fall, spin + hipYaw, tilt + .11f * fall);
    j[Spine].q =
        yxz((.037f + (dual ? .135f : 0)) * alive + (dual ? .193f : .246f) * walk + .019f * breath - .016f * inhale -
                .171f * prep + (magic || shooter ? .064f : .228f) * strike - (cannon ? .151f : .078f) * kick -
                .209f * back - .235f * cheer - .24f * ward + .103f * ready + .176f * land + .077f * air +
                .044f * gather + .192f * fall - .163f * reel + .092f * buckle + .027f * thud,
            .63f * sweep -
                (dual  ? .156f
                 : bow ? .036f
                       : .093f) *
                    alive -
                .254f * walk * beat + .136f * ready - .088f * pass - .057f * side + .044f * turn + .029f * inhale,
            -.077f * prep + .11f * strike - .043f * back - .138f * side + .054f * win * wave - .057f * turn +
                .035f * walk * stepRate - .062f * gather);
    j[Head].q =
        yxz(-.356f + (rig.detail ? .278f * alive : 0) - .177f * walk - (dual ? .104f : 0) -
                .019f * breath - .104f * strike - .038f * prep -
                .172f * cheer + .038f * back - .151f * echo * hitBack - .065f * ready - .087f * land +
                (id == Wolf ? .768f : .37f) * fall - .147f * reel + .113f * buckle + .068f * thud,
            -.77f * sweep + .062f * wave + .113f * walk * beat + .214f * turn - .075f * ready + .101f * pass +
                .068f * side,
            .036f * breath + .084f * echo - .121f * echo * hitSide + .084f * side + .22f * fall + .118f * reel);
    if (pose.Profile != 0)
    {
        // The profile looks left. Tip the near brim up around the figure's
        // forward axis while leaving both boots and the grip in place.
        const Q Chest = j[Hips].q * j[Spine].q;
        j[Head].q = Chest.inverse() * rotZ(pose.Profile) * Chest * j[Head].q;
    }
    if (rig.has[Beard]) j[Beard].q = rotX(.18f * alive + .062f * wave - .134f * strike);
    if (rig.has[Lids])
    {
        // Absolute time keeps a paused close-up still. Closing the lids is
        // suppressed during exertion, but an impact always makes them flinch.
        const float eyePhase = std::fmod(time * 2.64f / Tau + .16f * seed, 1.f);
        const float blink = weight(eyePhase, .647f, .679f, .726f) * (1 - strike) * (1 - walk) * (1 - win);
        j[Lids].s.y = 1 - .973f * std::max({fall, hit, blink, .19f * prep, .18f * cheer});
        j[Brows].p.y = .006f * cheer - .006f * strike - .003f * prep + .002f * breath;
        j[Brows].s.x = 1 - .045f * strike + .017f * cheer;
    }
    // Flatten soft layers against the back as the torso rolls onto the board.
    j[Locks].s.z = 1 - .76f * fall;
    j[Hem].s.z = 1 - .49f * fall;
    j[Cape].s.z = 1 - .63f * fall;
    const float folds = robe ? -limitReach(depth - .694f, 0, .017f) * footing : 0;
    j[Hem].s.y = 1 - .045f * buckle - .031f * stagger - folds;
    j[Cape].s.y = 1 - .049f * buckle - .056f * stagger;
    const float catchUp = weight(u, .291f, .587f, .951f) * active;
    const float drift = weight(u, .556f, .804f, 1) * active;
    const float lag = catchUp - .56f * drift - .53f * strike;
    const float trail = .264f * turn + .126f * ready - .137f * pass + .169f * air + .217f * echo * hitSide;
    j[Locks].q = xyz(.042f * wave + .26f * walk + .21f * strike - .131f * prep - .28f * fall + .236f * lag +
                         .124f * echo - .109f * thud + .172f * air - .124f * land,
                     .087f * wave + .116f * impact - .609f * trail,
                     .09f * breath - .32f * sweep - .17f * lag - .128f * reel - .54f * trail);
    j[Hem].q = xyz(robe ? -.044f - .194f * walk - .205f * prep - .113f * strike - .05f * fall
                        : .053f + .119f * walk + .128f * strike - .148f * fall,
                   -.247f * sweep + .154f * lag - .623f * trail, .09f * beat * walk - .056f * impact + .044f * echo);
    j[Cape].q =
        xyz(.128f + .062f * wave + (.429f - .081f * stepRate) * walk + .249f * strike - .077f * prep - .454f * fall +
                .296f * lag + .129f * echo + .17f * reel - .085f * thud + .152f * air + .106f * ready - .092f * land,
            .143f * breath - .493f * sweep + .326f * lag - trail,
            .072f * wave + .139f * walk * beat - .096f * impact + .136f * catchUp - .107f * drift - .348f * trail);

    if (pole)
    {
        Local &shaft = j[Shaft];
        float rx = .018f + .022f * wave + .024f * cheer - .051f * echo * hitBack + .244f * ready - .125f * pass +
                   .094f * walk - .071f * turn,
              rz;
        float high =
            .181f + .011f * breath + .227f * cheer + .041f * reel - .056f * buckle - .042f * ready - .027f * walk;
        if (thrust)
        {
            // A spear is chambered under the arm, a fork plunges and the
            // long staff strikes slightly higher, at the shoulder.
            rx += (spear ? (special ? .217f : .324f) : .171f) * prep + (spear && special ? .766f : .73f) * strike +
                  .123f * follow - .042f * impact;
            const float rest = id == Lion ? 1.258f : 1.018f;
            const float thrustEnd = spear ? 1.143f : id == Lion ? 1.439f : 1.602f;
            rz = rest + (spear && special ? .504f : .197f) * prep + (thrustEnd - rest) * strike + .18f * follow +
                 .027f * impact + .034f * cheer;
            high += (spear ? -.044f : .099f) * prep + .086f * strike + .018f * follow;
        }
        else if (id == Knight)
        {
            // Carry the crescent across the target and out past the left shoulder.
            rx += -.188f * prep + .574f * strike + .164f * follow + .141f * ready - .084f * pass;
            rz = 1.018f - .084f * prep + .196f * strike + .265f * follow + .112f * cheer;
            high += .099f * prep + .117f * strike + .013f * follow;
        }
        else if (id == Page)
        {
            // Shi Jin draws low, then lets the blade rise through the stroke.
            rx += .189f * prep + .619f * strike + .183f * follow;
            rz = 1.018f + .822f * prep + .307f * strike - .392f * follow + .112f * cheer;
            high += -.041f * prep + .117f * strike + .105f * follow;
        }
        else
        {
            rx += -.239f * prep + .153f * strike + .117f * follow;
            rz = .124f + .182f * prep + 1.121f * strike + .346f * follow + .25f * spell + .398f * cheer;
        }
        // A low, outward recovery keeps the butt clear of the upper body.
        // The pole owns both palms, even through a flinch or a change of gait.
        rz += .159f * ready - .074f * pass + .118f * walk + .102f * gather + .043f * echo * hitSide;
        high -= .055f * gather;
        shaft.q = rotZ(lerp(rz, 1.564f, fall)) * rotX(rx * alive);
        const V direction = shaft.q.rotate({0, 1, 0});
        shaft.p = {-.044f * prep + (thrust ? .103f : .083f) * strike - .031f * gather, high,
                   .331f - .016f * prep + .029f * strike + .013f * follow};
        if (id == Oak)
        {
            shaft.p = {-.493f + .228f * strike + .082f * cheer,
                       .141f + .265f * prep + .124f * strike + .289f * cheer + .025f * walk,
                       .18f + .238f * strike + .112f * follow + .054f * prep};
            shaft.p = shaft.p - direction * .184f;
            // When a side blow tips the monk towards his staff, the ferrule
            // plants first and pushes the gripping hand up. Solve the elbow
            // afterwards so that it remains on the same physical handle.
            const V sole = j[Spine].q.rotate(shaft.p - direction * .715f) + j[Spine].p;
            const float heel = j[Hips].q.rotate(sole).y + j[Hips].p.y;
            shaft.p.y -= limitReach(heel - .012f, 0, .018f) * footing;
        }
        for (const float s : {-1.f, 1.f})
        {
            if (id == Oak && s > 0) continue;
            const V grip = shaft.p - direction * (s * .184f) - j[s < 0 ? UpperArmR : UpperArmL].p;
            const float armReach = std::sqrt(std::max(0.f, sq(.462f) - sq(grip.x) - sq(grip.y)));
            shaft.p.z = limitReach(shaft.p.z, armReach + s * .184f * direction.z, .026f);
        }
        solveGrip(j, false, shaft.p + direction * .184f, shaft.q);
        if (id != Oak) solveGrip(j, true, shaft.p - direction * .184f, shaft.q);
    }
    if (rig.has[Sling]) j[Sling].p.z = -.248f + .137f * fall;

    const float upperLen = std::hypot(.348f, .009f), lowerLen = std::hypot(.326f, .009f);
    const float kneeBias = std::atan2(.009f, .348f), ankleBias = std::atan2(.009f, .326f);
    for (const float s : {-1.f, 1.f})
    {
        const bool right = s < 0;
        Local &leg = j[right ? ThighR : ThighL];
        Local &shin = j[right ? ShinR : ShinL];
        Local &foot = j[right ? FootR : FootL];
        // Two-link leg solve with stance and swing phases. The ankle offsets
        // in bind space are factored out before leveling the sole.
        const float swing = std::max(0.f, (s * stepRate + .417f) / 1.417f);
        const V target = unwind.rotate(ankles[right ? 0 : 1] - V{0, depth, 0});
        const float lateral = std::hypot(target.x, target.y);
        const float bend = std::acos(
            std::clamp((target.dot(target) - sq(upperLen) - sq(lowerLen)) / (2 * upperLen * lowerLen), -1.f, 1.f));
        const float pitch = -std::atan2(target.z, lateral) -
                            std::atan2(lowerLen * std::sin(bend), upperLen + lowerLen * std::cos(bend));
        leg.q = rotZ(alive * std::atan2(target.x, -target.y)) * rotX(lerp(pitch + kneeBias, .058f * s, fall));
        shin.q = rotX(lerp(bend - kneeBias - ankleBias, .164f, fall));
        foot.q = (stance * leg.q * shin.q).inverse() *
                 rotX((.251f - .406f * s * beat) * lift * sq(swing) + (s > 0 ? -.119f : .287f) * air - .43f * fall);

        if (pole && (id != Oak || right)) continue;
        Local &arm = j[right ? UpperArmR : UpperArmL];
        Local &elbow = j[right ? ForearmR : ForearmL];
        Local &palm = j[right ? PalmR : PalmL];
        const float carryPitch = .067f + s * .47f * beat * walk;
        float x = carryPitch, flex = .635f, out = .32f, twist = 0;
        float rx = .021f, ry = -.29f, rz = -s * .215f;
        if (bow)
        {
            const float aim = hold(u, .03f, .385f, .461f, .97f) * active;
            if (right)
            {
                x = -.39f - 1.139f * aim - .252f * cock;
                flex = .866f - .622f * aim + .152f * kick;
                out = .524f - .319f * aim;
                twist = .078f - .23f * aim;
                rx = -.297f + .282f * aim;
                ry = .846f * (1 - aim) - .541f * aim;
                rz = .133f + .329f * aim + .401f * spell;
            }
            else
            {
                x = -.323f - .051f * prep + .297f * strike;
                flex = 1.256f + .534f * prep + .614f * strike;
                twist = -.769f + .201f * prep;
                out = .182f + .211f * prep + .174f * strike;
            }
        }
        else if (id == Fang && !right)
        {
            out = .437f + .287f * spell;
            flex = 1.135f + .464f * spell;
            rx = .007f;
            ry = -.526f;
            rz = -.12f;
        }
        else if (blade && (right || dual))
        {
            // The leading wrist takes a different path from the following
            // wrist. Both blades are in flight at the recorded impact key.
            const float power = active * (special ? 1 : .598f), force = active * (special ? 1 : right ? .90f : .637f);
            const float windLoad = (right ? weight(u, 0, .181f, .404f) : weight(u, .027f, .233f, .493f)) * power;
            const float windup = (right ? weight(u, 0, .239f, .473f) : weight(u, .042f, .274f, .516f)) * power;
            const float lead = twin && special ? .416f : .45f;
            const float cut =
                (right ? weight(u, .091f, lead, .911f) : weight(u, .177f, special ? .507f : .573f, .956f)) * force;
            // Unwind the wrist after the elbow. Keep the leading arm extended
            // while the trailing blade crosses, then fold it back past the hip.
            const float edge =
                (right ? weight(u, .153f, lead + .036f, .945f) : weight(u, .213f, special ? .536f : .609f, .986f)) *
                force;
            const float cross = twin ? edge * (id == Swift ? .86f : special ? 1 : .72f) : 0;
            const float wrap = (right ? weight(u, .309f, .522f, .906f) : weight(u, .376f, .616f, .966f)) * active;
            const float scissor = twin && special ? weight(u, .352f, .566f, .794f) * active : 0;
            x = .026f + (heavy ? -.361f : .228f) * windLoad - (right ? 1.575f : 1.357f) * cut - .083f * wrap +
                s * (.166f * cross + .133f * scissor);
            flex = 1.047f + (heavy ? .91f : .424f) * windLoad - .764f * cut + .223f * wrap + .106f * gather;
            out = .451f + (.63f + (right ? .094f : .016f)) * windLoad - .292f * cut + (heavy ? .302f * cut : 0) +
                  .136f * wrap + .094f * gather;
            twist = s * (.115f * cut - .162f * cross - .054f * windLoad);
            const float restPitch = id == Frost ? .453f : id == Forge ? 2.609f : 2.163f;
            rx = restPitch -
                 (heavy         ? 2.446f
                  : id == Frost ? .87f
                                : 1.436f) *
                     windup -
                 (restPitch - (twin ? (right ? .956f : 1.105f) : 1.491f)) * edge + .093f * wrap + s * .112f * scissor;
            ry = -.26f + (.192f + s * .09f) * edge - .082f * windup;
            rz = -s * (.693f + .316f * windup - .608f * edge - .91f * cross - .142f * wrap - .072f * gather);
            if (id == Forge)
            {
                ry = -.018f;
                rz *= .6f;
            }
            if (id == Frost && special)
            {
                // Lift the sword first. The talisman catches up on the downbeat.
                x = .026f - 1.119f * invoke - 1.332f * release;
                flex = 1.047f + .183f * invoke - .653f * release;
                out = .451f + .374f * invoke - .219f * release;
                rx = .453f - .669f * invoke + .513f * release + .358f * finish;
                rz = .693f - .348f * invoke - .504f * release + .127f * finish;
            }
            x -= (right ? .243f : .124f) * ready + s * .105f * pass;
            rx += (id == Frost ? .207f : -.289f) * ready - .115f * pass;
            rz += s * .182f * ready - .106f * pass;
        }
        else if (id == Sage && !right)
        {
            x -= .706f * invoke + .266f * release;
            flex = .876f + .544f * invoke + .116f * release;
            out = .557f + .203f * release;
            rx -= .688f * release - .137f * finish;
            rz += .418f * release;
        }
        else if (right && id == Ember)
        {
            x = -.748f - .02f * cock + .096f * sight - .164f * kick;
            flex = 1.757f + .221f * cock - .686f * sight + .448f * kick - .778f * cheer;
            out = .628f - .124f * sight + .065f * kick - .81f * cheer;
            twist = -.556f + .098f * sight - .214f * cock;
            rx = -.215f * cock + .082f * sight;
            ry = .032f;
            rz = .023f;
        }
        else if (right && id == Falcon)
        {
            x = -.137f - 1.526f * prep - 1.451f * strike + .813f * follow;
            out = .77f + .615f * prep - .566f * strike;
            flex = 1.446f + .728f * prep - 1.215f * strike - .278f * follow;
            twist = .118f * strike;
        }
        else if (crossbow)
        {
            // Yan Qing braces the free hand against the turn. The bow comes
            // level before the string releases, then his elbow absorbs recoil.
            if (right)
            {
                x = -.33f + .206f * cock - 1.072f * sight - .035f * spell - .031f * kick - .213f * ready +
                    .092f * pass;
                flex = 1.11f + .548f * cock - .812f * sight + .275f * kick - .094f * ready;
                out = .539f + .145f * cock - .124f * sight + .085f * kick + .072f * gather;
                twist = .118f - .226f * sight - .173f * kick;
                rx = .145f - .137f * sight - .086f * follow + .146f * gather;
                ry = -.307f + .225f * sight + .127f * ready;
                rz = .29f + .216f * cock - .236f * sight - .139f * gather;
                // At board scale the back view hides a forward-held crossbow.
                // Lower it out to the side between shots, then return to aim.
                if (!rig.detail)
                {
                    const float carry =
                        (1 - hold(u, 0, .323f, .567f, 1) * active) * (1 - cheer) * (1 - .364f * ready + .096f * pass);
                    out += .286f * carry;
                    ry -= .717f * carry;
                    rx += .21f * carry;
                }
            }
            else
            {
                x = -.041f + .224f * beat * walk - .234f * cock + .436f * sight - .154f * kick - .283f * gather;
                flex = .912f + .366f * cock - .216f * sight + .134f * follow + .154f * gather;
                out = .449f + .23f * cock + .136f * sight + .168f * spell + .14f * kick;
                twist = -.474f + .328f * sight;
                rx = .172f;
                ry = -.533f;
                rz = .12f;
            }
        }
        else if (right)
        {
            x = -.244f - .124f * prep - .97f * strike - .67f * spell;
            flex = (id == Sage ? .895f : 1.188f) + .811f * prep - .917f * strike;
            out = .55f + .258f * prep + .229f * spell;
            rx = .027f - .391f * prep + .395f * strike;
            rz = .214f + .124f * prep - .257f * strike;
            if (id == Shen)
            {
                rz = .941f;
                rx = .39f;
                flex = 1.029f + .451f * prep;
            }
        }
        else
        {
            x += .353f * prep - 1.131f * strike - .421f * spell;
            flex += .753f * prep - .31f * strike;
            out += .363f * prep + .711f * spell;
        }
        if (right && (id == Solar || id == Halo || id == Lyra || id == Shen))
        {
            twist -= .569f * strike + .397f * cheer;
            if (id == Solar)
            {
                // Fan the command out to the side instead of across the eyes.
                twist -= .384f * spell + .263f * finish;
                rz += .363f + .486f * spell - .372f * finish;
                rx += .347f * spell + .502f * finish;
                ry += .544f * invoke + .222f * release;
            }
            else if (id == Halo)
            {
                x -= .514f * invoke;
                rz += .326f * strike - .325f * invoke + .308f * finish;
                rx -= .229f * invoke + .143f * release;
            }
            else if (id == Lyra)
            {
                x += .184f * invoke - .181f * release;
                flex += .26f * invoke;
                rx += .979f * release;
                rz += .333f * invoke - .296f * release;
            }
            else
            {
                rz += .475f * spell - .336f * finish;
                x -= .614f * invoke;
            }
        }
        // Offset the supporting gesture from the weapon. Each object
        // (gourd, seal, chain or letter) has a different arc and weight.
        if (!right && magic && special)
        {
            if (id == Lyra)
            {
                x = carryPitch - .633f * invoke - .196f * release;
                out = .32f + .403f * invoke + .174f * release;
                flex = .635f + .672f * invoke + .311f * release;
                rx += .245f * invoke - .193f * finish;
            }
            else if (id == Frost)
            {
                x = carryPitch - .283f * invoke - 1.36f * release;
                flex = .635f + .876f * invoke - .287f * release;
                out = .32f + .215f * invoke + .176f * finish;
                rx += .564f * release;
            }
            else if (id == Solar || id == Shen)
            {
                x = carryPitch + .508f * invoke + .638f * release - .298f * finish;
                flex = .635f + .347f * invoke - .116f * release;
                out = .32f + .238f * invoke + .356f * release;
            }
            else if (id == Halo)
            {
                x = carryPitch - .205f * invoke - 1.105f * release;
                flex = .635f + .488f * invoke - .117f * release;
                out = .32f + .769f * release + .263f * finish;
            }
            else if (cannon)
            {
                x = carryPitch - .774f * sight + .314f * kick;
                flex = .635f + .673f * sight + .237f * kick;
                out = .32f + .243f * sight + .205f * kick;
            }
        }
        if (id == Forge) out -= .484f * cheer;
        if (id == Falcon && right) rz += .886f * spell;
        // The elbow absorbs the blow before the cuff and wrist, with less
        // deflection on a loaded arm. At a run the two arms counter the legs.
        const float stability = right && shooter ? 1 - .76f * sight : 1;
        const float pump = (right && shooter ? .172f : .306f) * walk * beat;
        x += .044f * wave + (.153f * back + .074f * echo) * stability - (right ? .739f : .692f) * cheer -
             .192f * reel + .238f * buckle + s * (pump + .238f * air) - .106f * land - .056f * ready;
        flex += .119f * walk + .093f * air + .121f * echo * stability + .077f * pass;
        twist += s * .522f * cheer - .142f * side - .085f * turn;
        out += .041f * breath + (.227f * stagger + .092f * echo + s * .109f * side) * stability + .939f * cheer +
               .144f * reel + .092f * ready + .119f * air + .094f * land;
        rx += .078f * echo * hitBack - .043f * inhale;
        rz += .081f * echo * hitSide - .057f * turn;
        // Keep the loaded crossbow's fletching clear of the floor on landing.
        const float restTwist = crossbow && right ? .064f : 0;
        arm.q =
            rotY(twist * alive + restTwist * fall) * rotZ(s * lerp(out, .682f, fall)) * rotX(lerp(x, .033f, fall));
        elbow.q = rotX(-lerp(flex, .257f, fall));
        Q wrist = yxz(lerp(rx + .047f * wave - .32f * cheer, .028f, fall), lerp(ry, id == Ember ? 1.57f : 0, fall),
                      lerp(rz, -s * 1.434f, fall));
        if (right && shooter && sight > 0)
        {
            const Q sightLine = (j[Hips].q * j[Spine].q).inverse();
            const Q releaseAim = yxz((bow      ? -.079f
                                      : cannon ? -.082f
                                               : 0) -
                                         kick * (bow       ? .064f
                                                 : cannon  ? .278f
                                                 : special ? .159f
                                                           : .107f),
                                     0,
                                     crossbow ? .037f + .136f * kick
                                     : cannon ? 0
                                              : .114f);
            wrist = wrist.slerp(sightLine * releaseAim, sight);
        }
        palm.q = (arm.q * elbow.q).inverse() * wrist;
    }
    if (rig.has[Bolt])
    {
        // Retire the loaded bolt at exactly the simulation's projectile release.
        const float snap = smooth((u - .405f) / .045f), reset = smooth((u - .7f) / .17f);
        const float loose = snap * (1 - reset) * actionWeight;
        j[Catch].p.z = -.170f + .168f * loose;
        j[Bolt].p.z = -.170f + .354f * loose;
        const float size = 1 - .998f * smooth((u - .432f) / .018f) * (1 - smooth((u - .86f) / .084f)) * actionWeight;
        j[Bolt].s = {size, size, size};
    }
    if (rig.has[Draw])
    {
        const float draw = hold(u, .093f, .284f, .427f, .657f) * active;
        if (draw > 0)
        {
            const Q barrel = j[UpperArmR].q * j[ForearmR].q * j[PalmR].q;
            const V held = hand(j, false), rest = j[Draw].p;
            const V grip = rest - V{0, 0, .119f * hold(u, .171f, .359f, .442f, .602f)};
            const Q aim = j[UpperArmL].q * j[ForearmL].q * j[PalmL].q;
            solveGrip(j, true, barrel.rotate(grip) + held, aim, draw);
            const V nock = barrel.inverse().rotate(hand(j, true) - held);
            j[Draw].p = lerp(rest, nock, hold(u, .198f, .284f, .391f, .45f) * active);
        }
    }
    detailAction(rig, j, u, special, active, wave);
    if (rig.adult) adultMotion(rig, pose, j, u, alive);
}

// Build an affine and an inverse-transpose normal transform per joint, not per
// vertex. Nonuniform compression of a fallen cape must not crush its lighting.
struct Axes
{
    V x{1, 0, 0}, y{0, 1, 0}, z{0, 0, 1};
    V apply(V a) const { return x * a.x + y * a.y + z * a.z; }
};
struct Frame
{
    Axes axes{}, normals{};
    V origin{}, offset{};
};
struct Skin
{
    Frame frames[JointCount]{};
    float scale = 1;
    void solve(const Rig &rig, const Bones &bones)
    {
        scale = rig.scale;
        for (int i = 1; i < rig.count; ++i)
        {
            const Byte k = rig.order[i];
            const Frame &parent = frames[rig.parents[k]];
            const Local &b = bones[k];
            Frame &f = frames[k];
            const Q q = b.q.unit();
            const V x = q.rotate({1, 0, 0}), y = q.rotate({0, 1, 0}), z = q.rotate({0, 0, 1});
            f.axes = {parent.axes.apply(x) * b.s.x, parent.axes.apply(y) * b.s.y, parent.axes.apply(z) * b.s.z};
            f.normals = {parent.normals.apply(x) * (1 / b.s.x), parent.normals.apply(y) * (1 / b.s.y),
                         parent.normals.apply(z) * (1 / b.s.z)};
            f.origin = parent.origin + parent.axes.apply(b.p);
            f.offset = f.origin - f.axes.apply(rig.origins[k]);
        }
    }

    static V board(V v) { return {-v.z, v.x, v.y}; }
    V socket(Byte joint, V local) const
    {
        const Frame &f = frames[joint];
        return board((f.origin + f.axes.apply(local)) * scale);
    }
    void deform(const Point &a, V &position, V &normal) const
    {
        const Frame &first = frames[a.links[0]];
        V p = first.offset + first.axes.apply(a.p);
        V n = first.normals.apply(a.n);
        if (a.weights[1] > 0)
        {
            p = p * a.weights[0];
            n = n * a.weights[0];
            for (int j = 1; j < 4 && a.weights[j] > 0; ++j)
            {
                const Frame &f = frames[a.links[j]];
                p = p + (f.offset + f.axes.apply(a.p)) * a.weights[j];
                n = n + f.normals.apply(a.n) * a.weights[j];
            }
        }
        position = board(p * scale);
        normal = board(n.unit());
    }
};
} // namespace Shuihu::CastMotion

namespace Shuihu
{
namespace
{
TSharedPtr<const CastMotion::Rig> LoadCastRig(const FString &Id, bool Detailed)
{
    // Shared immutable geometry is bounded by the authored roster. Per-actor
    // motion, buffers and attachment points never enter this cache.
    check(IsInGameThread());
    static TMap<FString, TSharedPtr<const CastMotion::Rig>> Cache;
    const FString Key = Detailed ? FString(TEXT("Detail/")) + Id : Id;
    if (const auto *Existing = Cache.Find(Key)) return *Existing;
    const auto Encoded = StringCast<ANSICHAR>(*Id);
    const std::string_view Name(Encoded.Get(), static_cast<size_t>(Encoded.Length()));
    if (std::find(std::begin(CastMotion::Names), std::end(CastMotion::Names), Name) == std::end(CastMotion::Names))
        return nullptr;
    const FString Path = FPaths::ProjectContentDir() / TEXT("Folio/Cast") / (Key + TEXT(".cast"));
    TArray<uint8> Bytes;
    TSharedPtr<CastMotion::Rig> Asset = MakeShared<CastMotion::Rig>();
    if (!FPaths::FileExists(Path) || !FFileHelper::LoadFileToArray(Bytes, *Path) ||
        !Asset->load(Bytes.GetData(), Bytes.Num(), Name) || Asset->detail != Detailed)
    {
        if (Detailed)
        {
            // A partial high-resolution pack must still show every hero.
            auto Fallback = LoadCastRig(Id, false);
            if (Fallback) Cache.Add(Key, Fallback);
            return Fallback;
        }
        UE_LOG(LogTemp, Error, TEXT("Missing or invalid Shuihu character %s"), *Path);
        return nullptr;
    }
    Cache.Add(Key, Asset);
    return Asset;
}

FVector BoardVector(CastMotion::V V)
{
    return FVector(V.x, V.y, V.z);
}
} // namespace

struct FCast::FInstance
{
    TSharedPtr<const CastMotion::Rig> Rig;
    TWeakObjectPtr<UProceduralMeshComponent> Mesh;
    TWeakObjectPtr<UMaterialInterface> SourceMaterial;
    TWeakObjectPtr<UTexture2D> Joints;
    bool Accelerated=false;
    TArray<FVector> Positions, Normals;
    TArray<FProcMeshTangent> Tangents;
    FEdge LocalEdges[2];
    FVector LocalHead = FVector::ZeroVector;
    FTransform Placement = FTransform::Identity;
    FPose LastPose{};

    ~FInstance()
    {
        if (auto *Component = Mesh.Get()) Component->DestroyComponent();
    }

    void EvaluateBones(const FPose &Pose, CastMotion::Skin &Skin, FEdge (&Edges)[2]) const
    {
        CastMotion::Bones Bones;
        CastMotion::animate(*Rig, Pose, Bones);
        Skin.solve(*Rig, Bones);
        for (int i = 0; i < Rig->edges; ++i)
        {
            const auto &Socket = Rig->sockets[i];
            Edges[i] = {BoardVector(Skin.socket(Socket.bone, Socket.guard)),
                        BoardVector(Skin.socket(Socket.bone, Socket.tip))};
        }
    }

    void WorldEdges(const FEdge (&Edges)[2], const FTransform &World, TArray<FEdge> &Out) const
    {
        for (int i = 0; i < Rig->edges; ++i)
            Out.Add(FEdge{World.TransformPosition(Edges[i].Guard), World.TransformPosition(Edges[i].Tip)});
    }

    // Every texel stores one row of an affine transform or normal matrix.
    // The immutable rest mesh uses four FP16 UV sets. All joint pair codes
    // are integers below 1600 and therefore lossless even on half precision.
    static constexpr int32 RowSize=6, Capacity=40;
    static_assert(CastMotion::JointCount<=Capacity);
    struct FPalette
    {
        FUpdateTextureRegion2D Region{0,0,0,0,RowSize,Capacity};
        FVector4f Rows[Capacity][RowSize];
        explicit FPalette(const CastMotion::Skin& Skin)
        {
            FMemory::Memzero(Rows,sizeof(Rows));
            for(int32 Row=0; Row<CastMotion::JointCount; ++Row)
            {
                const auto& F=Skin.frames[Row];
                const auto& M=F.axes;
                const auto& N=F.normals;
                Rows[Row][0]=FVector4f(M.x.x,M.y.x,M.z.x,F.offset.x)*Skin.scale;
                Rows[Row][1]=FVector4f(M.x.y,M.y.y,M.z.y,F.offset.y)*Skin.scale;
                Rows[Row][2]=FVector4f(M.x.z,M.y.z,M.z.z,F.offset.z)*Skin.scale;
                Rows[Row][3]=FVector4f(N.x.x,N.y.x,N.z.x,0);
                Rows[Row][4]=FVector4f(N.x.y,N.y.y,N.z.y,0);
                Rows[Row][5]=FVector4f(N.x.z,N.y.z,N.z.z,0);
            }
        }
        void Upload(UTexture2D* Texture)
        {
            // Texture and source data have different lifetimes. UE calls
            // cleanup on the render thread after the copy was submitted.
            Texture->UpdateTextureRegions(0,1,&Region,sizeof(Rows[0]),sizeof(FVector4f),
                reinterpret_cast<uint8*>(Rows),[this](uint8*,const FUpdateTextureRegion2D*){delete this;});
        }
    };

    bool InitPalette(UProceduralMeshComponent* Component,UMaterialInterface* Base)
    {
        CastMotion::Skin Bind;
        EvaluateBones(FPose{},Bind,LocalEdges);
        LocalHead=BoardVector(Bind.socket(CastMotion::Head,{}));
        const FPalette Data(Bind);
        const TConstArrayView64<uint8> Bytes(reinterpret_cast<const uint8*>(Data.Rows),sizeof(Data.Rows));
        UTexture2D* Texture=UTexture2D::CreateTransient(RowSize,Capacity,PF_A32B32G32R32F,NAME_None,Bytes);
        if(!Texture)return false;
        Texture->SRGB=false;
        Texture->NeverStream=true;
        Texture->Filter=TF_Nearest;
        Texture->AddressX=TA_Clamp;
        Texture->AddressY=TA_Clamp;
        Texture->UpdateResource();
        UMaterialInstanceDynamic* Material=UMaterialInstanceDynamic::Create(Base,Component);
        if(!Material)return false;
        Material->SetTextureParameterValue(TEXT("Joints"),Texture);
        Component->SetMaterial(0,Material);
        Component->SetBoundsScale(3.2f);
        Joints=Texture;
        Accelerated=true;
        return true;
    }
    void Evaluate(const FPose &Pose)
    {
        CastMotion::Skin Skin;
        EvaluateBones(Pose, Skin, LocalEdges);
        LocalHead = BoardVector(Skin.socket(CastMotion::Head, {}));
        if(Accelerated)
        {
            if(auto* Texture=Joints.Get())
            {
                auto* Data=new FPalette(Skin);
                Data->Upload(Texture);
            }
            LastPose=Pose;
            return;
        }
        const int32 Count = Positions.Num();
        for (int32 i = 0; i < Count; ++i)
        {
            CastMotion::V P, N;
            Skin.deform(Rig->points[i], P, N);
            Positions[i] = BoardVector(P);
            Normals[i] = BoardVector(N);
            // Analytic orthogonal tangent. UVs store pigment parameters, so
            // the usual UV-derivative tangent is undefined on plain cloth.
            const float Sign = N.z < 0 ? -1.f : 1.f;
            const float A = -1.f / (Sign + N.z);
            Tangents[i] = FProcMeshTangent(1 + Sign * N.x * N.x * A, Sign * N.x * N.y * A, -Sign * N.x);
        }
        LastPose = Pose;
    }

    void CreateSurface(UProceduralMeshComponent *Component)
    {
        const int32 Count = static_cast<int32>(Rig->points.size());
        Positions.SetNumUninitialized(Count);
        Normals.SetNumUninitialized(Count);
        Tangents.SetNumUninitialized(Count);
        TArray<int32> Triangles;
        TArray<FVector2D> UV0, UV1, UV2, UV3;
        TArray<FColor> Colors;
        Triangles.Reserve(static_cast<int32>(Rig->indices.size()));
        UV0.Reserve(Count);
        UV1.Reserve(Count);
        UV2.Reserve(Count);
        UV3.Reserve(Count);
        Colors.Reserve(Count);
        for (const auto Index : Rig->indices)
            Triangles.Add(static_cast<int32>(Index));
        for (const auto &Paint : Rig->paint)
        {
            Colors.Emplace(Paint.r, Paint.g, Paint.b, Paint.material);
            UV0.Emplace(Paint.metal / 255., Paint.rough / 255.);
            if(!Accelerated)UV1.Emplace(Paint.fire / 255., Paint.ao / 255.);
        }
        if(Accelerated)
        {
            for(int32 I=0;I<Count;++I)
            {
                const auto& V=Rig->points[I];
                const auto& Paint=Rig->paint[I];
                const int32 Glow=FMath::Min(63,(int32(Paint.fire)+2)/4);
                const int32 Cavity=FMath::Min(31,(256-int32(Paint.ao))/2);
                UV1.Emplace(Glow*32+Cavity,V.weights[3]);
                UV2.Emplace(V.links[0]*Capacity+V.links[1],V.links[2]*Capacity+V.links[3]);
                UV3.Emplace(V.weights[1],V.weights[2]);
                Positions[I]=BoardVector(CastMotion::Skin::board(V.p));
                const auto N=CastMotion::Skin::board(V.n);
                Normals[I]=BoardVector(N);
                const float Sign=N.z<0?-1.f:1.f;
                const float A=-1.f/(Sign+N.z);
                Tangents[I]=FProcMeshTangent(1+Sign*N.x*N.x*A,Sign*N.x*N.y*A,-Sign*N.x);
            }
            Component->CreateMeshSection(0,Positions,Triangles,Normals,UV0,UV1,UV2,UV3,Colors,Tangents,false);
            Positions.Empty();Normals.Empty();Tangents.Empty();
            return;
        }
        // Oblique projections in unscaled author space. The grain travels
        // with the folds instead of swimming over the animated silhouette.
        for (const auto &Vertex : Rig->points)
        {
            const auto &P = Vertex.p;
            UV2.Emplace(P.x + .47 * P.z, P.y + .22 * P.z);
            UV3.Emplace(P.z - .47 * P.x, P.y + .22 * P.x);
        }
        Evaluate(FPose{});
        Component->CreateMeshSection(0, Positions, Triangles, Normals, UV0, UV1, UV2, UV3, Colors, Tangents, false);
    }
};

FCast::FCast() = default;
FCast::~FCast()
{
    Release();
}

bool FCast::Init(AActor *Owner, UMaterialInterface *Base, const FString &Id, bool Detailed)
{
    if (!IsValid(Owner) || !Owner->GetWorld() || !IsValid(Base)) return false;
    const auto Rig = LoadCastRig(Id, Detailed);
    if (!Rig) return false;
    auto *Current = Instance ? Instance->Mesh.Get() : nullptr;
    const bool SameActor = Current && Current->GetOwner() == Owner && Instance->SourceMaterial.Get() == Base &&
                           Instance->Rig->hero == Rig->hero;
    if (SameActor && Instance->Rig == Rig) return true;
    const bool Visible = !SameActor || Current->IsVisible();
    if (SameActor)
    {
        // Switching a highlighted pawn in and out of inspection should not
        // allocate and destroy its mesh section on every transition.
        Current->SetVisibility(false);
        if (Inactive && Inactive->Rig == Rig && Inactive->Mesh.IsValid())
        {
            Swap(Instance, Inactive);
            Update(Inactive->LastPose, Inactive->Placement);
            SetVisible(Visible);
            return true;
        }
        Inactive = MoveTemp(Instance);
    }
    else Release();
    Instance = MakeUnique<FInstance>();
    Instance->Rig = Rig;
    auto *Mesh = NewObject<UProceduralMeshComponent>(Owner);
    Mesh->SetMobility(EComponentMobility::Movable);
    if (Owner->GetRootComponent()) Mesh->SetupAttachment(Owner->GetRootComponent());
    Mesh->SetAbsolute(true, true, true);
    Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Mesh->SetGenerateOverlapEvents(false);
    Mesh->SetCanEverAffectNavigation(false);
    Mesh->SetCastShadow(true);
    Mesh->SetReceivesDecals(false);
    Mesh->SetVisibleInRayTracing(false);
    Mesh->SetMaterial(0, Base);
    Instance->Mesh = Mesh;
    Instance->SourceMaterial=Base;
    if(Base->GetFName()==TEXT("M_Cast") && !Instance->InitPalette(Mesh,Base))
    {
        Release();
        return false;
    }
    Instance->CreateSurface(Mesh);
    Mesh->RegisterComponent();
    if (Inactive) Update(Inactive->LastPose, Inactive->Placement);
    if (!Visible) Mesh->SetVisibility(false);
    return true;
}

bool FCast::IsDetailed() const
{
    return Instance && Instance->Rig->detail;
}

void FCast::Update(const FPose &Pose, const FTransform &World, bool bPortrait, const FVector &GroundLift)
{
    auto *Mesh = Instance ? Instance->Mesh.Get() : nullptr;
    if (!Mesh) return;
    const bool Changed = FMemory::Memcmp(&Pose, &Instance->LastPose, sizeof(FPose)) != 0;
    if (Changed) Instance->Evaluate(Pose);
    FTransform Placement = World;
    if (bPortrait)
    {
        Placement.SetTranslation(World.GetTranslation() - World.TransformVector(Instance->LocalHead));
    }
    else if (!GroundLift.IsZero() && Instance->Positions.Num())
    {
        // A tilted studio pose has a different lowest point at every heading.
        // Its support can move from a boot to the butt of the spear. Move
        // along the view ray so that point touches the court without shifting
        // the projected image, including while the turntable is paused.
        const FVector Axis = World.GetRotation().UnrotateVector(FVector::UpVector) * World.GetScale3D();
        double Bottom = FVector::DotProduct(Axis, Instance->Positions[0]);
        for (const FVector &V : Instance->Positions)
            Bottom = FMath::Min(Bottom, FVector::DotProduct(Axis, V));
        Placement.AddToTranslation(GroundLift * (-Bottom));
    }
    if (!Instance->Placement.Equals(Placement))
    {
        Instance->Placement = Placement;
        Mesh->SetWorldTransform(Placement);
    }
    if (!Changed || Instance->Accelerated) return;
    // Retain immutable indices, colors and all UV channels in the section.
    Mesh->UpdateMeshSection(0, Instance->Positions, Instance->Normals, {}, {}, Instance->Tangents);
}

void FCast::GetEdges(TArray<FEdge> &Out) const
{
    Out.Reset();
    if (!Instance || !Instance->Mesh.IsValid()) return;
    Instance->WorldEdges(Instance->LocalEdges, Instance->Placement, Out);
}

void FCast::SampleEdges(const FPose &Pose, const FTransform &World, TArray<FEdge> &Out) const
{
    Out.Reset();
    if (!Instance || !Instance->Mesh.IsValid()) return;
    CastMotion::Skin Skin;
    FEdge Edges[2];
    Instance->EvaluateBones(Pose, Skin, Edges);
    Instance->WorldEdges(Edges, World, Out);
}

bool FCast::SampleHeels(const FPose &Pose, const FTransform &World, FVector (&Out)[2]) const
{
    if (!Instance || !Instance->Mesh.IsValid()) return false;
    CastMotion::Skin Skin;
    FEdge Edges[2];
    Instance->EvaluateBones(Pose, Skin, Edges);
    const CastMotion::V Heel{0.f, -.022f, -.018f};
    Out[0] = World.TransformPosition(BoardVector(Skin.socket(CastMotion::FootR, Heel)));
    Out[1] = World.TransformPosition(BoardVector(Skin.socket(CastMotion::FootL, Heel)));
    return true;
}

void FCast::SetVisible(bool bVisible)
{
    if (auto *Mesh = Instance ? Instance->Mesh.Get() : nullptr) Mesh->SetVisibility(bVisible);
}

void FCast::Release()
{
    Inactive.Reset();
    Instance.Reset();
}
} // namespace Shuihu
