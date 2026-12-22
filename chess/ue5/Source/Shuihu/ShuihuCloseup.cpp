#include "ShuihuScene.h"
#include "Camera/CameraTypes.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/PointLightComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInterface.h"

namespace Shuihu
{
// A second orthographic camera looks at an isolated copy of the live rig.
// The shot follows the skull through the same action as the board figure.
// Nothing on the board is translated, hidden or slowed down to obtain it.
struct FScene::FCloseup
{
    AActor* Set=nullptr;
    USceneCaptureComponent2D* Lens=nullptr;
    UPointLightComponent *Key=nullptr,*Bounce=nullptr;
    FBrush Wash;
    // Replays know their cast times. Build at most one portrait rig per tick,
    // off screen, and keep it for repeat casts and backwards seeks in this bout.
    TMap<FString,TSharedPtr<FCast>> Figures;
    TArray<int32> Cues;
    TArray<int32> Personal;
    int32 Pinned=INDEX_NONE;
    int32 NextWarm=0;
    TSharedPtr<FCast> Figure;
    FVector Pivot{0,5800,930};
    FString Hero,Name,Skill;
    float Last=-1,Alpha=0,Beat=0;
    int32 ShotIndex=INDEX_NONE;
    bool OnRight=false;
    int32 Side=0;
    uint32 Tint=0;
    ~FCloseup()
    {
        Figure.Reset();
        Figures.Reset();
        Wash.Release();
        if(IsValid(Set))Set->Destroy();
    }
    UPointLightComponent* Lamp(const FVector& Offset)
    {
        auto* L=NewObject<UPointLightComponent>(Set);
        Set->AddInstanceComponent(L);
        L->SetMobility(EComponentMobility::Movable);
        L->SetCastShadows(false);
        L->SetUseInverseSquaredFalloff(false);
        L->SetLightFalloffExponent(2);
        L->SetAttenuationRadius(430);
        L->SetWorldLocation(Pivot+Offset);
        L->RegisterComponent();
        return L;
    }
    bool Init(UWorld* W,UMaterialInterface* Brush)
    {
        Set=W->SpawnActor<AActor>();
        if(!Set)return false;
        Lens=NewObject<USceneCaptureComponent2D>(Set);
        Set->AddInstanceComponent(Lens);
        Lens->bCaptureEveryFrame=false;
        Lens->bCaptureOnMovement=false;
        Lens->bUseRayTracingIfEnabled=false;
        Lens->bAlwaysPersistRenderingState=true;
        Lens->ProjectionType=ECameraProjectionMode::Orthographic;
        Lens->bAutoCalculateOrthoPlanes=false;
        Lens->bUpdateOrthoPlanes=false;
        Lens->OrthoWidth=74;
        Lens->PrimitiveRenderMode=ESceneCapturePrimitiveRenderMode::PRM_UseShowOnlyList;
        Lens->CaptureSource=ESceneCaptureSource::SCS_FinalColorLDR;
        Lens->ShowFlags.SetMotionBlur(false);
        Lens->ShowFlags.SetTemporalAA(false);
        Lens->ShowFlags.SetDynamicShadows(false);
        Lens->ShowFlags.SetAtmosphere(false);
        Lens->ShowFlags.SetFog(false);
        Lens->ShowFlags.SetVolumetricFog(false);
        auto& PP=Lens->PostProcessSettings;
        PP.bOverride_AutoExposureMethod=true; PP.AutoExposureMethod=AEM_Manual;
        PP.bOverride_AutoExposureApplyPhysicalCameraExposure=true;PP.AutoExposureApplyPhysicalCameraExposure=false;
        PP.bOverride_AutoExposureBias=true;PP.AutoExposureBias=-.18f;
        PP.bOverride_MotionBlurAmount=true;PP.MotionBlurAmount=0;
        PP.bOverride_BloomIntensity=true;PP.BloomIntensity=.28f;
        PP.bOverride_VignetteIntensity=true;PP.VignetteIntensity=.42f;
        Lens->PostProcessBlendWeight=1;
        auto* Target=NewObject<UTextureRenderTarget2D>(Set);
        Target->RenderTargetFormat=RTF_RGBA8_SRGB;
        Target->ClearColor=FLinearColor::Black;
        Target->InitAutoFormat(448,512);
        Lens->TextureTarget=Target;
        Lens->SetWorldLocationAndRotation(Pivot+FVector(-CP,0,SP)*550,FRotator(-37,0,0));
        Lens->RegisterComponent();
        Wash.Init(Set,Brush,-1);
        Key=Lamp(FVector(-120,-68,135));
        Key->SetLightColor(FLinearColor(1,.81f,.64f),false);
        Key->SetIntensity(3.15f);
        Bounce=Lamp(FVector(-39,125,72));
        return true;
    }
    TSharedPtr<FCast> Load(const FString& Id,UMaterialInterface* Ink)
    {
        if(const auto* Found=Figures.Find(Id))return *Found;
        auto Model=MakeShared<FCast>();
        if(!Model->Init(Set,Ink,Id,true))return {};
        Model->SetVisible(false);
        Figures.Add(Id,Model);
        return Model;
    }
    void Track(const FBody& H,const FEvent& Event,float Time,float End,UMaterialInterface* Ink)
    {
        const float Age=Time-Event.Time,Delta=Time-Event.Release;
        // Brighten the backlight on contact, then drop back behind the robe.
        const float Fade=FMath::Min(.29f,(End-Event.Release)*.57f);
        Alpha=Smooth(Age/.11f)*Smooth((End-Time)/FMath::Max(.04f,Fade));
        Beat=FMath::Exp(-FMath::Square(Delta/.133f));
        if(Alpha<.001f || (Hero==H.Id && Side==H.Side && Last==Time))return;
        const bool Changed=Hero!=H.Id;
        if(Changed)
        {
            auto Next=Load(H.Id,Ink);
            if(!Next){Alpha=0;return;}
            if(Figure)Figure->SetVisible(false);
            Figure=MoveTemp(Next);
            Figure->SetVisible(true);
            Hero=H.Id;
            Lens->ClearShowOnlyComponents();
            Lens->ShowOnlyActorComponents(Set);
            Lens->bCameraCutThisFrame=true;
        }
        Last=Time;Name=H.Name;Skill=H.Skill;Side=H.Side;
        Tint=H.Color;
        const float Life=Smooth(Age/(.92f+Event.Release-Event.Time));
        const FColor Color((Tint>>16)&255,(Tint>>8)&255,Tint&255);
        Bounce->SetLightColor(FLinearColor::FromSRGBColor(Color),false);
        Bounce->SetIntensity(3.65f+Beat*4.2f);
        const FVector Back=Pivot+FVector(CP,0,-SP)*170;
        Wash.Reset();
        Wash.Disc(Back,115,Side?0x532e28:0x0e4558,1,true);
        Wash.Disc(Back+ScreenAxis(Side?17:-17,-4),54+Beat*9,Tint,.46f+.34f*Beat,true);
        // Thin, broken gilt arcs turning in the plane of the lens.
        for(int32 K=0;K<3;++K)
        {
            FVector A;
            for(int32 I=0;I<=32;++I)
            {
                const float Angle=Life*1.4f+I*.053f+K*UE_TWO_PI/3.f;
                const auto B=Back+ScreenAxis(33*FMath::Cos(Angle),33*FMath::Sin(Angle)-4);
                if(I)Wash.Beam(A,B,.19f,.21f,0xffdfa2,.75f,.8f);
                A=B;
            }
        }
        Wash.Flush();
        const float Yaw=(Side?1.f:-1.f)*(21-17*Life);
        const FQuat Tilt=FRotator(-27,0,0).Quaternion()*FRotator(0,Yaw,0).Quaternion();
        const FVector Head=Pivot+ScreenAxis(Side?2.4:-2.4,-5.7);
        Lens->OrthoWidth=73-7*Life-1.5f*Beat;
        Figure->Update(H.Pose,FTransform(Tilt,Head,FVector(100)),true);
        Lens->CaptureSceneDeferred();
    }
};

void FScene::FollowCast(const FView& V)
{
    if(!Closeup)
    {
        Closeup=MakeShared<FCloseup>();
        if(!Closeup->Init(Owner->GetWorld(),Brush.Get())){Closeup.Reset();return;}
        // Commit to the same non-overlapping shots regardless of playback direction.
        // A cancelled attack never gets the release flash or a cut-in.
        float Free=0;
        for(int32 I=0;I<Events.Num();++I)
        {
            const FEvent& E=Events[I];
            if(E.Type!=TEXT("cast") || E.Time<Free || E.Cut>=0 || E.Release>FinalBlow+.0001f || !Find(E.Subject))continue;
            Closeup->Cues.Add(I);
            Free=E.Release+.42f;
        }
    }
    FCloseup& C=*Closeup;
    C.Alpha=0;
    while(C.Cues.IsValidIndex(C.NextWarm))
    {
        const FString& Key=Heroes[Events[C.Cues[C.NextWarm++]].Subject].Id;
        if(C.Figures.Contains(Key))continue;
        C.Load(Key,CastInk.Get());
        if(C.NextWarm==1 && V.Time<.45f)
        {
            // Allocate the render target, light passes and pipelines with the
            // match opening, instead of stalling the first attack that uses them.
            const FEvent& First=Events[C.Cues[0]];
            C.Track(Heroes[First.Subject],First,First.Time+.1f,First.Release+.92f,CastInk.Get());
            C.Last=-1;C.Alpha=0;
        }
        break;
    }
    if(V.Focus!=C.Pinned)
    {
        C.Pinned=V.Focus;
        C.Personal.Reset();
        C.ShotIndex=INDEX_NONE;
        if(const FBody* Lead=Find(C.Pinned))
        {
            for(int32 I=0;I<Events.Num();++I)
            {
                const auto& E=Events[I];
                if(E.Subject==C.Pinned && E.Type==TEXT("cast") && E.Cut<0 && E.Release<=FinalBlow+.0001f)
                    C.Personal.Add(I);
            }
            if(!C.Personal.IsEmpty())C.Load(Lead->Id,CastInk.Get());
        }
    }
    const auto& Schedule=V.Focus==INDEX_NONE?C.Cues:C.Personal;
    for(int32 Slot=0;Slot<Schedule.Num();++Slot)
    {
        const int32 I=Schedule[Slot];
        const FEvent& E=Events[I];
        if(E.Time>V.Time)break;
        float End=E.Release+.92f;
        if(Schedule.IsValidIndex(Slot+1))End=FMath::Min(End,Events[Schedule[Slot+1]].Time);
        if(End<=V.Time)continue;
        const auto& H=Heroes[E.Subject];
        if(!H.Visible || H.HP<=0)break;
        if(C.ShotIndex!=I)
        {
            // Stay on the chosen edge until the whole shot has faded. Move to
            // the opposite edge when a fighter would be hidden by the inset.
            C.ShotIndex=I;
            C.OnRight=H.Side!=0;
            float Weight[2]={};
            for(const auto& Unit:Heroes)if(Unit.Visible && Unit.HP>0)
            {
                const FVector2D P=Shot.Project(Unit.Point(.75f));
                if(P.Y>348 && P.Y<849 && (P.X<316 || P.X>1284))
                    Weight[P.X>800]+=(&Unit==&H?4.f:1.f);
            }
            if(Weight[C.OnRight?1:0]>Weight[C.OnRight?0:1])C.OnRight=!C.OnRight;
        }
        C.Track(H,E,V.Time,End,CastInk.Get());
        break;
    }
}

int32 FScene::ActorAt(const FView& V) const
{
    if(!V.Panel.IsEmpty() || V.Study>=0 || V.MouseX<0 || V.MouseX>1600 || V.MouseY<80 || V.MouseY>=805)return INDEX_NONE;
    if(V.Paused && V.MouseY>103 && (V.MouseX<240 || V.MouseX>1360))
    {
        int32 Rows=0;
        for(const auto& H:Heroes)Rows+=int32((H.Side!=0)==(V.MouseX>800));
        if(V.MouseY<166+Rows*49)return INDEX_NONE;
    }
    if(Closeup && Closeup->Alpha>.01f && V.MouseY>460 && V.MouseY<755 &&
       (Closeup->OnRight?V.MouseX>1366:V.MouseX<234))return INDEX_NONE;
    float Nearest=1;
    int32 Match=INDEX_NONE;
    for(int32 I=0;I<Heroes.Num();++I)
    {
        const auto& H=Heroes[I];
        if(!H.Visible || H.Pose.Dead>=0 || H.HP<=0)continue;
        const auto At=Tracking.Project(H.Point(.74f));
        const float X=(V.MouseX-At.X)/(H.Size*.52f*Tracking.Zoom);
        const float Y=(V.MouseY-At.Y)/(H.Size*.8f*Tracking.Zoom);
        if(X*X+Y*Y<Nearest){Match=I;Nearest=X*X+Y*Y;}
    }
    return Match;
}

void FScene::DrawCast(FPaint& P,const FView& V)
{
    if(!Closeup || !V.Panel.IsEmpty())return;
    const auto& C=*Closeup;
    if(C.Alpha<.01f || !IsValid(C.Lens))return;
    if(V.Paused || (V.MouseY>=7 && V.MouseY<=68 && V.MouseX>576 && V.MouseX<994))
    {
        int32 Rows=0;
        for(const auto& H:Heroes)Rows+=int32((H.Side!=0)==C.OnRight);
        if(Rows>5)return;
    }
    const uint32 Side=C.Side?0xff9881:0x82e8d8;
    constexpr float W=210,H=240;
    const float X=C.OnRight?1600-20-W+(1-C.Alpha)*(W+28):20-(1-C.Alpha)*(W+28);
    const float Y=464;
    P.Rect(X-4,Y-4,W+8,H+55,0x03141e,.93f);
    P.Capture(C.Lens->TextureTarget,X,Y,W,H);
    for(int32 I=0;I<15;++I)P.Rect(X,Y+H-75+5*I,W,5,0x061923,Smooth((I+.5f)/15.f));
    P.Rect(X,Y+H,W,47,0x061923);
    P.Rect(X-1,Y-1,W+2,1,0xe7bc77);
    P.Rect(X-1,Y-1,1,H+49,0xe7bc77);
    P.Rect(X+W,Y-1,1,H+49,0xe7bc77);
    P.Rect(X-1,Y+H+47,W+2,1,0xe7bc77);
    P.Rect(X+18,Y+H-1,W-36,1,Side,.56f);
    P.Text(X+W*.5f,Y+H-33,21,C.Name,Side,1);
    P.Text(X+W*.5f,Y+H+10,22,C.Skill,0xffe4ac,1);
    P.Rect(X-1,Y-1,W+2,3,Side,.78f+C.Beat*.22f);
}
}
