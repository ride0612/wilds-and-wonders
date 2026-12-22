#include "ShuihuTrail.h"

#include "GameFramework/Actor.h"
#include "Materials/MaterialInterface.h"
#include "ProceduralMeshComponent.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <string_view>

// The brush is evaluated in world space on the combat clock. The visible
// edge follows the sampled steel. Older points stay where the strike put them.
namespace Shuihu::Brushwork
{
struct Vec
{
    float x = 0, y = 0, z = 0;
    Vec operator+(Vec b) const { return {x + b.x, y + b.y, z + b.z}; }
    Vec operator-(Vec b) const { return {x - b.x, y - b.y, z - b.z}; }
    Vec operator*(float s) const { return {x * s, y * s, z * s}; }
    float dot(Vec b) const { return x * b.x + y * b.y + z * b.z; }
    Vec cross(Vec b) const { return {y * b.z - z * b.y, z * b.x - x * b.z, x * b.y - y * b.x}; }
    float length() const { return std::sqrt(dot(*this)); }
    Vec unit(Vec fallback) const
    {
        const float d = dot(*this);
        return d > 1e-6f ? *this * (1 / std::sqrt(d)) : fallback;
    }
};

constexpr Vec View{-.79872f, 0, .60170f};
constexpr Vec Right{0, 1, 0};
constexpr Vec Up{.60170f, 0, .79872f};
static float sat(float x)
{
    return std::clamp(x, 0.f, 1.f);
}
static float ramp(float x)
{
    x = sat(x);
    return x * x * (3 - 2 * x);
}
static Vec mix(Vec a, Vec b, float t)
{
    return a + (b - a) * t;
}
static Vec project(Vec v)
{
    return v - View * v.dot(View);
}
static float pigment(std::uint32_t channel)
{
    const float v = static_cast<float>(channel & 255u) / 255;
    return v <= .04045f ? v / 12.92f : std::pow((v + .055f) / 1.055f, 2.4f);
}

enum class Kind
{
    None,
    Thrust,
    Heavy,
    Pair,
    Dagger,
    Pole,
    Axe,
    Dart
};
static Kind weapon(std::string_view id)
{
    if (id == "wolf" || id == "warden" || id == "lion") return Kind::Thrust;
    if (id == "knight" || id == "tusk") return Kind::Heavy;
    if (id == "thorn" || id == "ash") return Kind::Pair;
    if (id == "veil") return Kind::Dagger;
    if (id == "oak" || id == "page") return Kind::Pole;
    if (id == "forge") return Kind::Axe;
    if (id == "swift") return Kind::Dart;
    return Kind::None;
}

struct Style
{
    Kind kind = Kind::None;
    Vec ink{}, light{}, metal{};
    int sign = 1;
    bool heavy = false;
    void set(Kind newKind, std::uint32_t rgb, int team)
    {
        kind = newKind;
        sign = team == 0 ? 1 : -1;
        heavy = kind == Kind::Axe || kind == Kind::Heavy;
        light = {pigment(rgb >> 16), pigment(rgb >> 8), pigment(rgb)};
        const bool cool = light.z > light.x;
        const Vec shadow = cool ? Vec{.012f, .058f, .154f} : Vec{.24f, .022f, .009f};
        ink = mix(shadow, light, .28f);
        metal = mix(light, cool ? Vec{.76f, .986f, 1} : Vec{1, .92f, .62f}, .77f);
    }
};

struct Knot
{
    Vec guard, tip;
    float time, phase;
};

struct Stroke
{
    // Dense frame bursts replace the newest point without losing lifetime.
    std::array<Knot, 80> points{};
    int count = 0;
    bool strong = false;
    float stop = -1;
    float life() const { return strong ? .206f : .132f; }
    float end() const { return count ? points[count - 1].time : -10.f; }
    bool alive(float t) const
    {
        return count > 1 && t >= end() - .0002f && t - end() < life() && (stop < 0 || t - stop < .082f);
    }
    void append(const Knot &point)
    {
        if (count >= 2 && point.time - points[count - 2].time < .006f) --count;
        if (count == static_cast<int>(points.size()))
        {
            std::move(points.begin() + 1, points.end(), points.begin());
            --count;
        }
        points[count++] = point;
    }
    void interrupt(float t)
    {
        if (stop < 0) stop = t;
    }

    // Phase and time are monotone within one stroke. Cubic Hermite includes
    // unequal sample intervals, so a short last substep does not kink the rim.
    Vec point(float t, int &i, Vec &guard) const
    {
        while (i + 2 < count && points[i + 1].time < t)
            ++i;
        const Knot &a = points[i];
        const Knot &b = points[i + 1];
        const Knot &prev = points[std::max(0, i - 1)];
        const Knot &next = points[std::min(count - 1, i + 2)];
        const float h = b.time - a.time;
        const float u = sat((t - a.time) / h);
        const Vec va = (b.tip - prev.tip) * (h / (b.time - prev.time));
        const Vec vb = (next.tip - a.tip) * (h / (next.time - a.time));
        guard = mix(a.guard, b.guard, u);
        return mix(a.tip, b.tip, ramp(u)) + va * (u * (1 - u) * (1 - u)) - vb * (u * u * (1 - u));
    }
};

struct History
{
    Style style;
    Stroke strokes[2];
    float lastTime = -1, lastPhase = -1;
    bool casting = false;
    int hands = 0;

    void reset()
    {
        for (auto &stroke : strokes)
        {
            stroke.count = 0;
            stroke.stop = -1;
        }
        lastTime = lastPhase = -1;
    }

    // Return false for exact pause samples, avoiding mesh uploads at rest.
    bool sample(const FPose &pose, const Knot *edges, int n)
    {
        const float t = pose.Time;
        if (lastTime >= 0 && std::abs(t - lastTime) < .00001f) return false;
        const bool cast = pose.Cast >= 0;
        const float phase = cast ? pose.Cast : pose.Attack;
        if (n != hands || t < lastTime || t - lastTime > .12f) reset();
        hands = n;
        const bool cancelled = pose.ActionWeight < .999f || pose.Dead >= 0;
        const bool newSwing = phase >= 0 && (lastPhase < 0 || phase + .012f < lastPhase || casting != cast);
        for (int hand = 0; hand < n; ++hand)
        {
            Stroke &s = strokes[hand];
            if (cancelled)
            {
                s.interrupt(t);
                continue;
            }
            if (cast && style.kind == Kind::Dart) continue; // airborne knives have their own path
            const bool twin = style.kind == Kind::Pair || style.kind == Kind::Dart;
            // Huyan Zhuo circles the second baton in place while winding
            // up. Start that ribbon on its downward stroke, after the pivot.
            const bool delayed = hand && style.kind == Kind::Heavy;
            const float start = delayed ? (cast ? .38f : .295f)
                                        : (style.kind == Kind::Axe && cast ? .09f : .145f) + (hand ? .053f : 0.f);
            const float finish = hand ? (cast ? .554f : .612f) : (twin && cast ? .46f : .486f);
            if (phase < start || phase > finish) continue;
            if (newSwing || s.stop >= 0 || s.strong != cast || t - s.end() > .088f ||
                (s.count && (phase < s.points[s.count - 1].phase - .01f ||
                             (edges[hand].tip - s.points[s.count - 1].tip).length() > 138.f)))
            {
                s.count = 0;
                s.stop = -1;
                s.strong = cast;
            }
            s.append({edges[hand].guard, edges[hand].tip, t, phase});
        }
        lastTime = t;
        lastPhase = phase;
        casting = cast;
        return true;
    }
};

constexpr int Lanes = 9;
constexpr int MaxSteps = 22;
struct Budget
{
    int steps, sparks;
    int vertices() const { return (steps + 1) * Lanes + sparks * 5; }
    int indices() const { return steps * (Lanes - 1) * 6 + sparks * 12; }
};
static Budget budget(int quality)
{
    return quality < 1 ? Budget{8, 1} : quality < 2 ? Budget{14, 3} : Budget{MaxSteps, 6};
}

// A fixed index layout per weapon lets every fighter and spark share one
// procedural mesh section. Only positions and vertex colors change in combat.
template <typename Index> static void topology(Budget b, int first, Index triangle)
{
    for (int step = 0; step < b.steps; ++step)
        for (int lane = 0; lane < Lanes - 1; ++lane)
        {
            const int i = first + step * Lanes + lane;
            triangle(i, i + 1, i + Lanes);
            triangle(i + Lanes, i + 1, i + Lanes + 1);
        }
    for (int k = 0; k < b.sparks; ++k)
    {
        const int i = first + (b.steps + 1) * Lanes + k * 5;
        for (int j = 0; j < 4; ++j)
            triangle(i, i + 1 + j, i + 1 + (j + 1) % 4);
    }
}

template <typename Emit>
static void sparks(const Stroke &s, const Style &style, int hand, float now, Budget b, Vec edge, Emit emit)
{
    // Each fleck belongs to a phase crossing, never a render frame. Backfill
    // its initial position by interpolation when playback crosses the release.
    constexpr float births[] = {.394f, .442f, .351f, .418f, .376f, .462f};
    for (int k = 0; k < b.sparks; ++k)
    {
        const float phase = births[k] + (hand ? .066f : 0.f);
        int i = 1;
        while (i < s.count && s.points[i].phase < phase)
            ++i;
        const auto blank = [&]()
        {
            for (int q = 0; q < 5; ++q)
                emit(s.points[s.count - 1].tip, style.ink, 0.f);
        };
        if (i >= s.count || s.points[i - 1].phase >= phase || (!s.strong && k >= 3))
        {
            blank();
            continue;
        }
        const Knot &a = s.points[i - 1];
        const Knot &z = s.points[i];
        const float u = sat((phase - a.phase) / (z.phase - a.phase));
        const float elapsed = std::max(0.f, now - (a.time + (z.time - a.time) * u));
        const float age = elapsed / ((s.strong ? .157f : .103f) + .012f * static_cast<float>(k % 3));
        const float energy = ramp((z.tip - a.tip).length() / (335.f * (z.time - a.time)));
        if (age >= 1 || energy < .03f)
        {
            blank();
            continue;
        }

        const Vec root = mix(a.tip, z.tip, u);
        const Vec axis = (root - mix(a.guard, z.guard, u)).unit(Up);
        const Vec tangent = (z.tip - a.tip).unit(axis);
        const Vec across = View.cross(tangent).unit(Right);
        const float turn = static_cast<float>((k % 2 ? 1 : -1) * (hand ? -1 : 1) * style.sign);
        const Vec velocity = tangent * (132.f + 39.f * static_cast<float>(k % 3)) +
                             across * (turn * (157.f + 42.f * static_cast<float>(k % 4))) +
                             axis * (s.strong ? 138.f : 83.f) + Up * 55.f;
        const Vec p = root + velocity * elapsed - Vec{0, 0, 516.f * elapsed * elapsed} + View * 1.5f;
        const Vec dir = project(velocity - Vec{0, 0, 1032.f * elapsed}).unit(Right);
        const float size = (s.strong ? 1.86f : 1.32f) * (1 - .68f * age);
        const Vec width = View.cross(dir) * size;
        const float alpha = energy * (1 - ramp(age)) * (s.stop < 0 ? 1.f : 1 - ramp((now - s.stop) / .08f));
        emit(p, style.metal, alpha * .98f);
        emit(p + dir * (size * 2.15f), style.metal, .68f * alpha);
        emit(p + width, edge, .32f * alpha);
        emit(p - dir * (size * (style.heavy ? 8.f : 5.5f)), edge, 0.f);
        emit(p - width, edge, .32f * alpha);
    }
}

template <typename Emit>
static void paint(const Stroke &s, const Style &style, int hand, float now, Budget b, Emit emit)
{
    const bool thrust = style.kind == Kind::Thrust;
    const float age = sat((now - s.end()) / s.life());
    const float fade = (1 - ramp(age)) * (s.stop < 0 ? 1.f : 1 - ramp((now - s.stop) / .082f));
    const float first = std::max(s.points[0].time, now - s.life());
    const float span = std::max(0.f, s.end() - first);
    const Vec edge = hand && style.kind == Kind::Pair ? mix(style.light, Vec{1, .134f, .023f}, .35f) : style.light;

    Vec tips[MaxSteps + 1], guards[MaxSteps + 1];
    float distance[MaxSteps + 1]{};
    int interval = 0;
    for (int i = 0; i <= b.steps; ++i)
    {
        const float u = static_cast<float>(i) / static_cast<float>(b.steps);
        tips[i] = s.point(first + span * u, interval, guards[i]);
        if (i) distance[i] = distance[i - 1] + project(tips[i] - tips[i - 1]).length();
    }
    const float total = distance[b.steps];
    const float lengthAlpha = ramp(total / (s.strong ? 31.f : 20.f));
    const float opacity = lengthAlpha * fade * (hand ? .85f : 1.f);
    const float strength = hand && style.kind == Kind::Heavy ? .64f : 1.f;
    const float width = (s.strong ? 17.f : 10.f) *
                        (style.heavy ? 1.22f
                         : thrust    ? .8f
                                     : 1.f) *
                        strength * (hand ? .87f : 1.f) * (.44f + .56f * lengthAlpha) * (1 - .58f * age);
    Vec prior{};
    for (int i = 0; i <= b.steps; ++i)
    {
        const float u = distance[i] / std::max(.001f, total);
        const Vec blade = (tips[i] - guards[i]).unit(Up);
        const Vec tangent = tips[std::min(i + 1, b.steps)] - tips[std::max(0, i - 1)];
        // Keep the broad side facing across the swing even on a direct thrust
        // into the camera. The blade supplies the radial component in depth.
        Vec across = View.cross(tangent).unit(project(blade).unit(Up));
        if (across.dot(i ? prior : blade) < 0) across = across * (-1);
        prior = across;
        const Vec radial = mix(across, blade, thrust ? .13f : .31f).unit(across);
        const Vec centre = tips[i] + View * .93f;
        const float shoulder = ramp(u * 1.67f) * (.28f + .72f * (1 - ramp((u - .69f) * 3.23f)));
        // At the end of a backhand the tip may briefly turn back toward
        // itself. Limit the width to the local bend radius before it folds.
        const Vec left = project(tips[i] - tips[std::max(0, i - 1)]);
        const Vec right = project(tips[std::min(b.steps, i + 1)] - tips[i]);
        const Vec centreline = (left + right).unit(Up);
        const float bend = (left.unit(centreline) - right.unit(centreline)).length();
        const float run = (left.length() + right.length()) * ((i == 0 || i == b.steps) ? 1.f : .5f);
        const float speed = run * static_cast<float>(b.steps) / std::max(.0001f, span);
        const float flow = ramp(speed / (s.strong ? 200.f : 260.f));
        const float a = opacity * ramp(u * 2.64f) * (1 - .24f * ramp((u - .84f) * 6.25f)) * (.24f + .76f * flow);
        const float cap = std::min(.24f * total, .59f * run / std::max(.005f, bend) + .55f);
        const Vec radius = radial * std::min(cap, width * (.08f + .92f * shoulder) * (.45f + .55f * flow));
        // Separated filament, translucent colored shoulder, fine hot rim,
        // then a narrow outward falloff. The rim stops at the actual tip.
        const float echo = s.strong ? .53f : .27f;
        const float arc = 1.36f - .29f * u + .083f * std::sin(8.f * u);
        emit(centre - radius * (arc + .15f), style.ink, 0.f);
        emit(centre - radius * arc, edge, a * echo);
        emit(centre - radius * (arc - .12f), style.light, 0.f);
        emit(centre - radius * .91f, style.ink, a * .12f);
        emit(centre - radius * .49f, edge, a * .39f);
        emit(centre - radius * .164f, edge, a * .79f);
        emit(centre, style.metal, a * .98f);
        emit(centre + radius * .118f, edge, a * .58f);
        emit(centre + radius * .37f, edge, 0.f);
    }
    sparks(s, style, hand, now, b, edge, emit);
}
} // namespace Shuihu::Brushwork

namespace Shuihu
{
namespace
{
Brushwork::Vec TrailPosition(const FVector &P)
{
    return {static_cast<float>(P.X), static_cast<float>(P.Y), static_cast<float>(P.Z)};
}
uint8 TrailByte(float Value)
{
    return static_cast<uint8>(Brushwork::sat(Value) * 255.f + .5f);
}
} // namespace

struct FTrail::FBatch
{
    TWeakObjectPtr<UProceduralMeshComponent> Mesh;
    TMap<FString, Brushwork::History> Actors;
    TArray<FVector> Points;
    TArray<FColor> Colors;
    int32 Capacity = 0, Quality = -1;
    float LastDraw = -1;
    bool Changed = true, Visible = false;

    struct FSlice
    {
        const Brushwork::History *Actor;
        int32 Hand;
    };

    void Draw(UProceduralMeshComponent *Component, float Time, int32 Level)
    {
        if (!Changed && Time == LastDraw && Quality == Level) return;
        Changed = false;
        LastDraw = Time;
        TArray<FSlice, TInlineAllocator<32>> Active;
        for (const auto &Pair : Actors)
        {
            const auto &Track = Pair.Value;
            for (int32 Hand = 0; Hand < Track.hands; ++Hand)
                if (Track.strokes[Hand].alive(Time)) Active.Add(FSlice{&Track, Hand});
        }
        if (Active.IsEmpty())
        {
            if (Visible) Component->SetVisibility(false);
            Visible = false;
            return;
        }

        const Brushwork::Budget Detail = Brushwork::budget(Level);
        const bool Resize = Quality != Level || Active.Num() > Capacity;
        if (Resize)
        {
            Quality = Level;
            Capacity = FMath::DivideAndRoundUp(Active.Num(), 4) * 4;
            Points.SetNumUninitialized(Capacity * Detail.vertices());
            Colors.SetNumUninitialized(Points.Num());
        }

        int32 Cursor = 0;
        const auto Emit = [&](Brushwork::Vec P, Brushwork::Vec C, float Alpha)
        {
            Points[Cursor] = FVector(P.x, P.y, P.z);
            Colors[Cursor++] = FColor(TrailByte(C.x), TrailByte(C.y), TrailByte(C.z), TrailByte(Alpha));
        };
        for (const FSlice &Slice : Active)
            Brushwork::paint(Slice.Actor->strokes[Slice.Hand], Slice.Actor->style, Slice.Hand, Time, Detail, Emit);
        check(Cursor == Active.Num() * Detail.vertices());
        // Collapse unused slots onto a live point instead of stretching bounds
        // to the world origin. No triangles connect adjacent weapon slots.
        for (int32 i = Cursor; i < Points.Num(); ++i)
        {
            Points[i] = Points[0];
            Colors[i] = FColor::Transparent;
        }
        if (Resize)
        {
            TArray<int32> Indices;
            Indices.Reserve(Capacity * Detail.indices());
            for (int32 i = 0; i < Capacity; ++i)
                Brushwork::topology(Detail, i * Detail.vertices(),
                                    [&](int32 A, int32 B, int32 C)
                                    {
                                        Indices.Add(A);
                                        Indices.Add(B);
                                        Indices.Add(C);
                                    });
            Component->CreateMeshSection(0, Points, Indices, {}, {}, Colors, {}, false);
        }
        else
            Component->UpdateMeshSection(0, Points, {}, {}, Colors, {});
        if (!Visible) Component->SetVisibility(true);
        Visible = true;
    }
};

FTrail::FTrail() = default;
FTrail::~FTrail()
{
    Release();
}

void FTrail::Init(AActor *Owner, UMaterialInterface *Brush)
{
    Release();
    if (!IsValid(Owner) || !Owner->GetWorld() || !IsValid(Brush)) return;
    Batch = MakeUnique<FBatch>();
    auto *Mesh = NewObject<UProceduralMeshComponent>(Owner);
    Mesh->SetMobility(EComponentMobility::Movable);
    if (Owner->GetRootComponent()) Mesh->SetupAttachment(Owner->GetRootComponent());
    Mesh->SetAbsolute(true, true, true);
    Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Mesh->SetGenerateOverlapEvents(false);
    Mesh->SetCanEverAffectNavigation(false);
    Mesh->SetVisibleInRayTracing(false);
    Mesh->SetCastShadow(false);
    Mesh->SetReceivesDecals(false);
    Mesh->SetTranslucentSortPriority(2);
    Mesh->SetMaterial(0, Brush);
    Mesh->SetVisibility(false);
    Mesh->RegisterComponent();
    Batch->Mesh = Mesh;
}

void FTrail::Sample(const FString &UID, const TArray<FEdge> &Edges, const FPose &Pose, uint32 RGB, int32 Side,
                    const FString &Id)
{
    if (!Batch || Edges.IsEmpty()) return;
    const auto Encoded = StringCast<ANSICHAR>(*Id);
    const auto Kind = Brushwork::weapon(std::string_view(Encoded.Get(), static_cast<size_t>(Encoded.Length())));
    if (Kind == Brushwork::Kind::None) return;
    auto &Track = Batch->Actors.FindOrAdd(UID);
    if (Track.style.kind != Kind)
    {
        Track.reset();
        Track.style.set(Kind, RGB, Side);
    }
    const int32 Hands = FMath::Min(2, Edges.Num());
    Brushwork::Knot Points[2];
    for (int32 i = 0; i < Hands; ++i)
        Points[i] = {TrailPosition(Edges[i].Guard), TrailPosition(Edges[i].Tip), 0, 0};
    if (Track.sample(Pose, Points, Hands)) Batch->Changed = true;
}

void FTrail::Draw(float Seconds, int32 Quality)
{
    if (auto *Mesh = Batch ? Batch->Mesh.Get() : nullptr) Batch->Draw(Mesh, Seconds, FMath::Clamp(Quality, 0, 2));
}

void FTrail::Clear()
{
    if (!Batch) return;
    Batch->Actors.Reset();
    Batch->Changed = true;
    if (auto *Mesh = Batch->Mesh.Get()) Mesh->SetVisibility(false);
    Batch->Visible = false;
}

void FTrail::Release()
{
    if (!Batch) return;
    if (auto *Mesh = Batch->Mesh.Get()) Mesh->DestroyComponent();
    Batch.Reset();
}
} // namespace Shuihu
