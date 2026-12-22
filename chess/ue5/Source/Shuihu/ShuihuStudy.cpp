#include "ShuihuStudy.h"

#include "ShuihuScene.h"
#include "ShuihuSkills.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInterface.h"

namespace Shuihu
{
namespace
{
// Limits in hundredths of a figure unit. Each bound encloses the skinned
// vertices over an entire action, including the turntable sweep. A changing
// animation phase must never change framing or push a boot through the floor.
struct FStudyRange
{
    uint8 Radius, Top, Bottom;
};

struct FStudyEntry
{
    const TCHAR *Key;
    uint32 Hue;
    int32 ThreeSize, ThreeInset;
    FStudyRange Modes[4];
    float StillSize = 0;
};

// Enclose both LODs and the weapon sockets over the motion cycle. Stored
// ranges include a margin of .04 for between-sample extrema. The last
// column uses the shallower eight-degree elevation for the still figure.
constexpr FStudyEntry StudyRoster[] = {
    {TEXT("oak"), 0xffbf54, 241, 16, {{71, 179, 32}, {112, 200, 41}, {162, 223, 44}, {159, 224, 44}}, 280},
    {TEXT("arrow"), 0x69dfbf, 249, 16, {{66, 145, 19}, {79, 147, 39}, {110, 183, 28}, {109, 182, 28}}, 290},
    {TEXT("sage"), 0xed8b78, 255, 16, {{52, 143, 19}, {82, 144, 37}, {112, 162, 27}, {113, 175, 27}}, 297},
    {TEXT("thorn"), 0xffa66e, 248, 16, {{67, 146, 20}, {99, 145, 40}, {158, 188, 44}, {150, 207, 43}}, 288},
    {TEXT("knight"), 0xa3deb7, 228, 16, {{59, 181, 27}, {128, 184, 40}, {162, 208, 43}, {161, 209, 43}}, 265},
    {TEXT("solar"), 0xf7dda4, 249, 16, {{53, 147, 19}, {79, 149, 37}, {105, 168, 28}, {116, 186, 28}}, 290},
    {TEXT("lion"), 0xffe07e, 244, 16, {{52, 161, 27}, {115, 165, 40}, {146, 193, 43}, {142, 194, 43}}, 284},
    {TEXT("halo"), 0xf9bd68, 247, 32, {{87, 176, 20}, {98, 168, 38}, {128, 192, 29}, {115, 213, 29}}, 287},
    {TEXT("frost"), 0x98deff, 247, 16, {{66, 147, 19}, {112, 162, 37}, {146, 206, 28}, {142, 230, 28}}, 288},
    {TEXT("tusk"), 0x95c9fd, 239, 16, {{61, 155, 20}, {98, 149, 40}, {156, 186, 44}, {154, 205, 44}}, 277},
    {TEXT("rime"), 0x70f7ff, 239, 16, {{64, 156, 19}, {78, 151, 38}, {109, 180, 28}, {108, 179, 28}}, 278},
    {TEXT("wolf"), 0x9ed4ff, 234, 16, {{54, 172, 26}, {129, 190, 39}, {167, 207, 41}, {175, 207, 47}}, 272},
    {TEXT("ember"), 0xff885c, 242, 16, {{81, 172, 20}, {101, 165, 38}, {106, 175, 29}, {105, 173, 29}}, 281},
    {TEXT("forge"), 0xff713b, 236, 15, {{74, 151, 20}, {92, 149, 41}, {151, 178, 45}, {169, 206, 60}}, 283},
    {TEXT("falcon"), 0xffe091, 215, 16, {{62, 188, 19}, {87, 178, 38}, {105, 187, 40}, {104, 188, 40}}, 250},
    {TEXT("ash"), 0xff7077, 242, 16, {{64, 158, 19}, {96, 147, 38}, {155, 185, 42}, {149, 204, 42}}, 281},
    {TEXT("moon"), 0xc4bdff, 249, 16, {{47, 145, 19}, {99, 148, 38}, {129, 184, 28}, {128, 184, 28}}, 290},
    {TEXT("warden"), 0x82ded8, 234, 16, {{61, 174, 29}, {124, 187, 40}, {156, 210, 43}, {154, 211, 43}}, 272},
    {TEXT("veil"), 0x62ebff, 254, 16, {{49, 144, 19}, {77, 141, 39}, {131, 155, 42}, {134, 166, 42}}, 296},
    {TEXT("lyra"), 0x9af6c4, 255, 16, {{50, 146, 19}, {73, 145, 37}, {94, 157, 28}, {100, 174, 28}}, 296},
    {TEXT("fang"), 0xffa758, 253, 16, {{69, 149, 21}, {110, 165, 39}, {124, 165, 31}, {126, 175, 31}}, 294},
    {TEXT("shen"), 0xfcd677, 252, 16, {{47, 143, 19}, {73, 145, 37}, {87, 155, 28}, {78, 164, 28}}, 293},
    {TEXT("swift"), 0xb4abec, 256, 16, {{52, 141, 19}, {74, 141, 38}, {126, 163, 41}, {124, 176, 42}}, 298},
    {TEXT("page"), 0xffb85c, 236, 16, {{57, 171, 27}, {123, 186, 39}, {161, 216, 42}, {161, 216, 42}}, 275},
};

struct FStudyFrame
{
    float X, Y, Size;
};

FStudyFrame StudyFrame(const FStudyEntry &Entry, int32 Mode, int32 Angle, float Orbit)
{
    if (Mode == 0 && Entry.StillSize > 0) return {590.f, 650.f, Entry.StillSize};
    // Tighter measured bounds at fixed headings. Between them each point's
    // displacement is at most the chord of its rotation about the base.
    static constexpr FStudyRange Fixed[4][3] = {
        {{69, 166, 20}, {67, 177, 19}, {69, 164, 11}},
        {{117, 136, 39}, {93, 193, 23}, {117, 183, 34}},
        {{123, 167, 42}, {166, 216, 23}, {123, 216, 16}},
        {{157, 185, 55}, {175, 219, 24}, {157, 230, 45}},
    };
    const auto &Full = Entry.Modes[Mode];
    float Radius = Full.Radius, Top = Full.Top, Bottom = Full.Bottom;
    if (Angle < 3)
    {
        const auto &Cardinal = Fixed[Mode][Angle];
        const float Delta = 2.f * Radius * FMath::Abs(FMath::Sin(Orbit * .5f));
        Radius = FMath::Min(Radius, Cardinal.Radius + Delta);
        Top = FMath::Min(Top, Cardinal.Top + Delta * .602f);
        Bottom = FMath::Min(Bottom, Cardinal.Bottom + Delta * .602f);
    }
    Bottom = FMath::Max(Bottom, 23.f);
    const float Size = FMath::Min3(298.f, 41200.f / Radius, 56800.f / (Top + Bottom));
    const float GroundY = FMath::Clamp(650.f, 136.f + Top * Size * .01f, 706.f - Bottom * Size * .01f);
    return {590.f, GroundY, Size};
}

float StudyPhase(float Time, bool Strong)
{
    // Preserve the simulation's release at .45 while stretching the motion
    // for inspection. A short natural guard separates successive strikes.
    const float T = FMath::Fmod(Time, Strong ? 1.8f : 1.4f);
    const float Duration = Strong ? 1.32f : .96f;
    if (T >= Duration) return -1.f;
    const float Hit = Duration * (Strong ? 7.f / 12.f : 4.f / 7.f);
    const float Before = .45f / Hit, After = .55f / (Duration - Hit);
    const float Rate = .92f * 2 * Before * After / (Before + After);
    const auto Pace = [](float X, float A, float B) { return X + X * (1 - X) * ((A - 1) * (1 - X) - (B - 1) * X); };
    if (T <= Hit) return .45f * Pace(T / Hit, 1.13f, Rate / Before);
    return .45f + .55f * Pace((T - Hit) / (Duration - Hit), Rate / After, 1.28f);
}

FPose StudyPose(float Time, int32 Mode)
{
    FPose P;
    P.Time = Time;
    P.CutPhase = -1;
    if (Mode == 1)
    {
        P.Walk = 1;
        P.StridePhase = FMath::Fmod(Time, .72f) * (2 * UE_PI / .72f);
    }
    else if (Mode == 2)
        P.Attack = StudyPhase(Time, false);
    else if (Mode == 3)
        P.Cast = StudyPhase(Time, true);
    return P;
}

FTransform StudyPlacement(const FStudyFrame &Frame, float Time, int32 Angle, float Orbit)
{
    // The approved profile faces screen left. Orbit follows the drag, so
    // turning the handle right carries the front of the model to the right.
    const float Degrees = (Angle == 3 ? -45.f * Time : 90.f * Angle) - FMath::RadiansToDegrees(Orbit);
    return FTransform(FRotator(0, Degrees, 0), FloorAt(Frame.X, Frame.Y, .72), FVector(Frame.Size));
}

void StudyStill(FCast &Model, const FPose &Pose, const FStudyFrame &Frame, float Time, int32 Angle, float Orbit)
{
    auto Placement = StudyPlacement(Frame, Time, Angle, Orbit);
    // The fixed court is seen from 37 degrees. Give full-length plates an
    // effective eight degrees so an eye is visible under the snow hat.
    Placement.SetRotation(FRotator(-29, 0, 0).Quaternion() * Placement.GetRotation());
    Model.Update(Pose, Placement, false, FVector(-CP / SP, 0, 1));
}

FTransform StudyPortrait(const FString &Id, float Time, int32 Angle, float Orbit)
{
    // Keep the court camera and its original light direction. Turning the
    // whole bust *after* yaw lowers the effective elevation from 37 to 14
    // degrees at every heading. Translate along the view ray so the full
    // figure stays above the court, even where the portrait crops the legs.
    const bool Hat = Id == TEXT("wolf");
    const bool Crest = Id == TEXT("ash") || Id == TEXT("rime");
    const float Size = Hat ? 882.f : 935.f;
    const float Y = Hat ? 428.f : Crest ? 416.f : 399.f;
    const float Degrees = (Angle == 3 ? -45.f * Time : 90.f * Angle) - FMath::RadiansToDegrees(Orbit);
    const FQuat Rotation = FRotator(-23, 0, 0).Quaternion() * FRotator(0, Degrees, 0).Quaternion();
    const FVector Pivot = FloorAt(590, Y) + FVector(-CP, 0, SP) * (2.67 * Size);
    return FTransform(Rotation, Pivot, FVector(Size));
}

bool StudyProjectile(const FString &Id)
{
    return Id == TEXT("moon") || Id == TEXT("rime") || Id == TEXT("arrow") ||
           Id == TEXT("ember") || Id == TEXT("falcon") || Id == TEXT("swift");
}

// A shallow contact shadow with a bronze perimeter, not a floating pedestal.
// Keep it in the board plane so the live directional shadow can cross it.
void StudySeal(FBrush &Ground, const FStudyFrame &Frame, uint32 Hue)
{
    const FVector P = FloorAt(Frame.X, Frame.Y, .37);
    const float R = Frame.Size * .363f;
    Ground.Disc(P, R * 1.14f, 0x081b23, .68f, false, .93f, 56);
    Ground.Disc(P, R * .78f, 0x07131c, .64f, false, .72f, 48);
    Ground.Ring(P, R, 2.45f, 0x433525, .84f, 0, 2 * UE_PI, 80);
    Ground.Ring(P, R, 1.10f, 0xe7c789, .91f, 0, 2 * UE_PI, 80);
    Ground.Ring(P, R * .884f, .86f, Hue, .48f, 0, 2 * UE_PI, 64);
    for (int32 K = 0; K < 4; ++K)
    {
        const float A = K * .5f * UE_PI;
        const FVector N(FMath::Cos(A), FMath::Sin(A), 0);
        const FVector B(-N.Y, N.X, 0);
        const FVector Mark = P + N * R;
        const float D = R * .042f;
        const auto L = Mark + B * D, H = Mark - B * D;
        Ground.Triangle(Mark + N * (D * 1.7f), L, H, 0xffe3a3, 1, .89f, .89f);
        Ground.Triangle(Mark - N * (D * 1.7f), L, H, 0xebb764, .8f, 1, 1);
        Ground.Ring(P, R * .936f, 1.85f, 0xffd894, .76f, A - .124f, .248f, 10);
    }
}
} // namespace

struct FStudy::FDisplay
{
    TWeakObjectPtr<AActor> Owner;
    TWeakObjectPtr<UMaterialInterface> Ink;
    TUniquePtr<FCast> Models[3];
    FBrush Ground, FxGround, FxAir;
    FTrail Light;
    TArray<FEdge> Edges;
    FString Id;
    const FStudyEntry *Entry = nullptr;
    float Previous = -1, LastOrbit = 0;
    int32 LastMode = -1, LastAngle = -1;
    bool Active = false;

    bool EnsureModel(int32 Index)
    {
        if (Models[Index]) return true;
        auto Model = MakeUnique<FCast>();
        if (!Model->Init(Owner.Get(), Ink.Get(), Id, true)) return false;
        Models[Index] = MoveTemp(Model);
        return true;
    }

    void ShowThree(float Time, bool Changed)
    {
        if (!EnsureModel(1) || !EnsureModel(2)) return;
        const FPose Pose = StudyPose(Time, 0);
        if (Changed)
        {
            Light.Clear();
            Ground.Reset();
        }
        for (int32 I = 0; I < 3; ++I)
        {
            const float Centre = 590.f + static_cast<float>(I - 1) * (283.f - Entry->ThreeInset);
            const FStudyFrame Frame{Centre, 571.f, static_cast<float>(Entry->ThreeSize)};
            if (Changed)
            {
                Models[I]->SetVisible(true);
                StudySeal(Ground, Frame, Entry->Hue);
            }
            if (Entry->StillSize > 0) StudyStill(*Models[I], Pose, Frame, Time, I, 0);
            else Models[I]->Update(Pose, StudyPlacement(Frame, Time, I, 0));
        }
        if (Changed) Ground.Flush();
    }

    void ClearSignature()
    {
        FxGround.Reset();
        FxAir.Reset();
        if (!Owner.IsValid()) return;
        FxGround.Flush();
        FxAir.Flush();
    }

    void ShowPortrait(float Time, int32 Angle, float Orbit)
    {
        if (LastMode != 5)
        {
            Models[0]->SetVisible(true);
            for (int32 I = 1; I < 3; ++I)
                if (Models[I]) Models[I]->SetVisible(false);
            Ground.Reset();
            Ground.Flush();
            Light.Clear();
        }
        Models[0]->Update(StudyPose(Time, 0), StudyPortrait(Id, Time, Angle, Orbit), true);
    }

    void ShowOne(float Time, int32 Mode, int32 Angle, float Orbit, int32 Quality, bool Changed)
    {
        const FStudyFrame Frame = StudyFrame(*Entry, Mode, Angle, Orbit);
        if (Changed)
        {
            Models[0]->SetVisible(true);
            for (int32 I = 1; I < 3; ++I)
                if (Models[I]) Models[I]->SetVisible(false);
            Ground.Reset();
            StudySeal(Ground, Frame, Entry->Hue);
            Ground.Flush();
        }
        FCast &Model = *Models[0];
        const FPose Pose = StudyPose(Time, Mode);
        if (Mode == 0 && Entry->StillSize > 0) StudyStill(Model, Pose, Frame, Time, Angle, Orbit);
        else Model.Update(Pose, StudyPlacement(Frame, Time, Angle, Orbit));

        // Rebuild just the visible tail after a seek or a paused turn. No
        // historic sample mutates the visible mesh, even on an orbit.
        const bool Rebuild = Changed || Time < Previous || Time - Previous > .212f;
        if (Rebuild) Light.Clear();
        if (Mode != 2 && Mode != 3) return;
        const float From = Rebuild ? FMath::Max(0.f, Time - .216f) : Previous;
        const int32 Steps = FMath::Max(1, FMath::CeilToInt((Time - From) * 112.f));
        for (int32 I = Rebuild ? 0 : 1; I < Steps; ++I)
        {
            const float T = From + (Time - From) * I / Steps;
            const FPose Past = StudyPose(T, Mode);
            Model.SampleEdges(Past, StudyPlacement(Frame, T, Angle, Orbit), Edges);
            Light.Sample(Id, Edges, Past, Entry->Hue, 0, Id);
        }
        Model.GetEdges(Edges);
        Light.Sample(Id, Edges, Pose, Entry->Hue, 0, Id);
        Light.Draw(Time, Quality);
        if (Mode != 3) return;
        // Sample the launch in the current heading. Recoil must not drag the
        // missile back to the hand when paused, scrubbed or rotated.
        const float Cycle = FMath::Fmod(Time, 1.8f);
        if (Cycle >= .77f && Cycle <= 1.73f && StudyProjectile(Id))
        {
            FPose Launch = StudyPose(Time - Cycle + .77f, 3);
            Launch.Cast = .45f;
            Model.SampleEdges(Launch, StudyPlacement(Frame, Time, Angle, Orbit), Edges);
        }
        FxGround.Reset();
        FxAir.Reset();
        const float Yaw = FMath::DegreesToRadians(Angle == 3 ? 45.f * Time : -90.f * Angle) + Orbit;
        StudySignature(FxGround, FxAir, Id, Frame.X, Frame.Y, Frame.Size, Yaw, Time, Quality, Edges);
        FxGround.Flush();
        FxAir.Flush();
    }
};

FStudy::FStudy() = default;
FStudy::~FStudy()
{
    Release();
}

void FStudy::Init(AActor *Owner, UMaterialInterface *Ink, UMaterialInterface *Brush, UMaterialInterface *Spark)
{
    Release();
    if (!IsValid(Owner) || !IsValid(Ink) || !IsValid(Brush) || !IsValid(Spark)) return;
    Display = MakeUnique<FDisplay>();
    Display->Owner = Owner;
    Display->Ink = Ink;
    Display->Light.Init(Owner, Spark);
    Display->Ground.Init(Owner, Brush, 0);
    Display->FxGround.Init(Owner, Brush, 1);
    Display->FxAir.Init(Owner, Spark, 2);
}

bool FStudy::Show(const FString &Id)
{
    if (!Display || !Display->Owner.IsValid() || !Display->Ink.IsValid()) return false;
    FDisplay &D = *Display;
    if (D.Active && D.Id == Id) return true;
    Hide();
    if (D.Id != Id)
    {
        D.Entry = nullptr;
        for (const auto &Candidate : StudyRoster)
            if (Id == Candidate.Key)
            {
                D.Entry = &Candidate;
                break;
            }
        for (auto &Model : D.Models)
            Model.Reset();
        D.Id = Id;
    }
    if (!D.Entry || !D.EnsureModel(0)) return false;
    D.Active = true;
    Tick(0, 0, 0, 0, 1);
    return true;
}

void FStudy::Tick(float Time, int32 Mode, int32 Angle, float Orbit, int32 Quality)
{
    if (!Display || !Display->Active || !Display->Owner.IsValid()) return;
    auto &D = *Display;
    Time = FMath::Max(Time, 0.f);
    Mode = FMath::Clamp(Mode, 0, 5);
    Angle = FMath::Clamp(Angle, 0, 3);
    const bool Changed = Mode != D.LastMode || (Mode != 4 && (Angle != D.LastAngle || Orbit != D.LastOrbit));
    if (D.LastMode == 3 && Mode != 3) D.ClearSignature();
    if (Mode == 5)
        D.ShowPortrait(Time, Angle, Orbit);
    else if (Mode == 4)
        D.ShowThree(Time, Changed);
    else
        D.ShowOne(Time, Mode, Angle, Orbit, Quality, Changed);
    D.Previous = Time;
    D.LastAngle = Angle;
    D.LastMode = Mode;
    D.LastOrbit = Orbit;
}

void FStudy::Hide()
{
    if (!Display || !Display->Active) return;
    auto &D = *Display;
    D.Active = false;
    D.LastMode = -1;
    D.Previous = -1;
    for (auto &Model : D.Models)
        if (Model) Model->SetVisible(false);
    D.Light.Clear();
    D.ClearSignature();
    D.Ground.Reset();
    if (D.Owner.IsValid()) D.Ground.Flush();
}

void FStudy::Release()
{
    if (!Display) return;
    Display->Light.Release();
    Display->Ground.Release();
    Display->FxGround.Release();
    Display->FxAir.Release();
    Display.Reset();
}
} // namespace Shuihu
