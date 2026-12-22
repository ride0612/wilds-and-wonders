#include "ShuihuScene.h"
#include "ShuihuSound.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "GameFramework/PlayerController.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "Engine/DirectionalLight.h"
#include "Engine/Texture2D.h"
#include "EngineUtils.h"
#include "Components/StaticMeshComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/PointLightComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/Base64.h"
#include "Misc/CommandLine.h"

namespace Shuihu
{
bool FScene::Init(UWorld* World,APlayerController* Player)
{
    Owner=World->SpawnActor<AActor>();
    Ink.Reset(LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Juyi/M_Ink.M_Ink")));
    if(!FParse::Param(FCommandLine::Get(),TEXT("JuyiCPU")))
        CastInk.Reset(LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Juyi/M_Cast.M_Cast")));
    if(!CastInk.IsValid())CastInk.Reset(Ink.Get());
    UE_LOG(LogTemp,Display,TEXT("SHUIHU | board material %s"),*GetNameSafe(CastInk.Get()));
    Brush.Reset(LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Juyi/M_Brush.M_Brush")));
    Spark.Reset(LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Juyi/M_Spark.M_Spark")));
    Camera=World->SpawnActor<ACameraActor>();
    if(!Ink.IsValid() || !Brush.IsValid() || !Spark.IsValid() || !Owner || !Camera)return false;
    // The editor-only standing pair is excluded when cooking. Hide its shadow during PIE too.
    for(TActorIterator<AActor> It(World);It;++It)
    {
        AActor* Thing=*It;
        if(Thing->IsEditorOnly())
        {
            Thing->SetActorHiddenInGame(true);
            Thing->SetActorTickEnabled(false);
            continue;
        }
        if(auto* Plane=Cast<AStaticMeshActor>(Thing))
        {
            auto* Mesh=Plane->GetStaticMeshComponent();
            if(Mesh && Mesh->GetMaterial(0) && Mesh->GetMaterial(0)->GetName().Contains(TEXT("M_Scroll")))
                {
                    Scroll=Mesh->CreateDynamicMaterialInstance(0);
                    Platform=Mesh;
                    PlatformOrigin=Mesh->GetComponentTransform();
                }
        }
        if(auto* L=Cast<ADirectionalLight>(Thing))
        {
            auto* Light=L->FindComponentByClass<UDirectionalLightComponent>();
            if(Light)
            {
                if(Light->CastShadows)Sun=Light;
                else if(L->GetActorRotation().Yaw> -80)River=Light;
                else Rim=Light;
            }
        }
    }
    if(!Scroll || !Sun)return false;
    auto* C=Camera->GetCameraComponent();
    C->SetProjectionMode(ECameraProjectionMode::Orthographic);
    C->SetConstraintAspectRatio(false);
    C->bOverrideAspectRatioAxisConstraint=true;
    C->SetAspectRatioAxisConstraint(EAspectRatioAxisConstraint::AspectRatio_MaintainXFOV);
    C->SetAutoCalculateOrthoPlanes(false);
    C->SetUpdateOrthoPlanes(false);
    C->SetOrthoNearClipPlane(5); C->SetOrthoFarClipPlane(6300); C->SetOrthoWidth(1600);
    auto& PP=C->PostProcessSettings;
    PP.bOverride_AutoExposureMethod=true; PP.AutoExposureMethod=AEM_Manual;
    PP.bOverride_AutoExposureApplyPhysicalCameraExposure=true; PP.AutoExposureApplyPhysicalCameraExposure=false;
    PP.bOverride_AutoExposureBias=true; PP.AutoExposureBias=-.2f;
    PP.bOverride_MotionBlurAmount=true; PP.MotionBlurAmount=0;
    PP.bOverride_BloomIntensity=true; PP.BloomIntensity=.34f;
    PP.bOverride_VignetteIntensity=true; PP.VignetteIntensity=.24f;
    PP.bOverride_AmbientOcclusionIntensity=true; PP.AmbientOcclusionIntensity=.57f;
    PP.bOverride_AmbientOcclusionRadius=true; PP.AmbientOcclusionRadius=68;
    C->PostProcessBlendWeight=1;
    Camera->SetActorLocationAndRotation(FloorAt(800,450)+FVector(-CP*3000,0,SP*3000),FRotator(-37,0,0));
    Player->bAutoManageActiveCameraTarget=false;
    Player->SetViewTarget(Camera);
    Ground.Init(Owner,Brush.Get(),-2);Air.Init(Owner,Spark.Get(),4);
    Trail.Init(Owner,Spark.Get());
    Figure.Init(Owner,Ink.Get(),Brush.Get(),Spark.Get());
    for(int32 I=0;I<6;++I)
    {
        auto* L=NewObject<UPointLightComponent>(Owner);
        Owner->AddInstanceComponent(L);
        L->SetMobility(EComponentMobility::Movable);
        L->SetCastShadows(false);
        L->SetUseInverseSquaredFalloff(false);
        L->SetLightFalloffExponent(3.4f);
        L->SetVisibility(false);
        L->RegisterComponent();
        Lamps.Add(L);
    }
    SetWeather(TEXT("court"));
    return true;
}

void FScene::Shut()
{
    Closeup.Reset();
    Heroes.Reset();Figure.Release();Trail.Release();Ground.Release();Air.Release();Lamps.Reset();
    if(IsValid(Owner))Owner->Destroy();
    if(IsValid(Camera))Camera->Destroy();
    Ink.Reset(); CastInk.Reset(); Brush.Reset(); Spark.Reset();
}

void FScene::SetWeather(const FString& Name)
{
    if(!Scroll || Arena==Name)return;
    const bool Night=Name==TEXT("night"), Snow=Name==TEXT("snow"), Fire=Name==TEXT("fire"), Dawn=Name==TEXT("dawn");
    const bool Gallery=Name==TEXT("studio");
    Arena=Night||Snow||Fire||Dawn||Gallery?Name:TEXT("court");
    const FString Asset=TEXT("/Game/Juyi/")+Arena+TEXT(".")+Arena;
    if(auto* Tex=LoadObject<UTexture2D>(nullptr,*Asset)) Scroll->SetTextureParameterValue(TEXT("Scroll"),Tex);
    auto Tune=[](UDirectionalLightComponent* L,float Power,FLinearColor Tint)
    {
        if(!L)return;
        L->SetLightColor(Tint,false);
        L->SetIntensity(Power);
    };
    Tune(Sun,Night?2.45f:Fire?2.95f:Snow?2.72f:3.15f,
        Night?FLinearColor(.65f,.83f,1):Fire?FLinearColor(1,.64f,.41f):Snow?FLinearColor(.86f,.94f,1):FLinearColor(1,.89f,.74f));
    Tune(River,Night?1.7f:1.95f,Night?FLinearColor(.64f,.86f,1):FLinearColor(.76f,.86f,1));
    Tune(Rim,Fire?2.35f:1.5f,Snow?FLinearColor(.75f,.91f,1):FLinearColor(1,.75f,.52f));
    if(Gallery)
    {
        Tune(Sun,2.65f,FLinearColor(1,.87f,.73f));
        Tune(River,3.13f,FLinearColor(1,.94f,.85f));
        Tune(Rim,3.85f,FLinearColor(.48f,.74f,1));
    }
    if(Camera)Camera->GetCameraComponent()->PostProcessSettings.AutoExposureBias=Gallery?-.055f:Night?.16f:Fire?.04f:Snow?-.36f:-.22f;
}

void FScene::ReadBattle(const FRecord& Tape)
{
    Frames=int32(Num(Tape,TEXT("count"))); Fps=int32(Num(Tape,TEXT("fps"),30));
    TArray<uint8> Raw;
    if(Frames<=0 || Frames>50000 || Fps<1 || Fps>120 || Heroes.Num()>48 ||
       !FBase64::Decode(Str(Tape,TEXT("frames")),Raw) ||
       Raw.Num()!=int64(Frames)*Heroes.Num()*26*sizeof(float))
    {
        Frames=0;
        return;
    }
    Tracks.SetNumUninitialized(Raw.Num()/sizeof(float));
    FMemory::Memcpy(Tracks.GetData(),Raw.GetData(),Raw.Num());
    Tape->RemoveField(TEXT("frames"));
    TMap<FString,int32> Index;
    for(int32 I=0;I<Heroes.Num();++I)Index.Add(Heroes[I].UID,I);
    const auto Resolve=[&](const FString& S){const int32* V=Index.Find(S);return V?*V:-1;};
    for(const auto& Value:Array(Tape,TEXT("events")))
    {
        const auto& A=Value->AsObject();
        FEvent& E=Events.AddDefaulted_GetRef();
        E.Type=Str(A,TEXT("type")); E.Time=Num(A,TEXT("t"));
        E.Subject=Resolve(Str(A,TEXT("uid"))); E.Source=Resolve(Str(A,TEXT("source"))); E.Target=Resolve(Str(A,TEXT("target")));
        E.Fx=Str(A,TEXT("fx")); E.Kind=Str(A,TEXT("kind"));
        E.Amount=FMath::RoundToInt(Num(A,TEXT("amount"))); E.Blocked=FMath::RoundToInt(Num(A,TEXT("blocked")));
        E.Duration=Num(A,TEXT("duration")); E.Travel=Num(A,TEXT("travel")); E.Crit=Flag(A,TEXT("crit"));
        E.Leap=E.Type==TEXT("move") && Flag(A,TEXT("jump"));
        E.Impact=E.Time+Num(A,TEXT("hit")); E.Release=E.Impact-E.Travel;
        for(const auto& T:Array(A,TEXT("targets"))) E.Targets.Add(Resolve(T->AsString()));
    }
    for(const auto& Value:Array(Tape,TEXT("cues")))
    {
        const auto& Cue=Value->AsObject();
        const int32 I=int32(Num(Cue,TEXT("index"),-1));
        if(!Events.IsValidIndex(I))continue;
        auto& E=Events[I];
        E.Release=Num(Cue,TEXT("release")); E.Impact=Num(Cue,TEXT("impact")); E.Cut=Num(Cue,TEXT("cut"),-1);
    }
}

bool FScene::Apply(const FRecord& State,FView& View)
{
    const auto Old=Phase;
    Phase=Str(State,TEXT("phase"));
    Previous=-1; LastSound=-1; Trail.Clear(); Shake=0;
    Closeup.Reset();
    View.Focus=INDEX_NONE; View.FocusZoom=2.28f;
    Tracks.Reset(); Events.Reset(); Frames=0;
    if(Phase!=Old || Phase==TEXT("combat"))
    {
        DesiredZoom=1;
        Shot=Tracking=FShot{};
        Transition=View.Clock;
    }
    if(Phase==TEXT("home"))
    {
        Cells.Reset();
        for(const auto& V:Array(State,TEXT("points")))
        {
            const auto& P=V->AsObject();
            Cells.Add({Num(P,TEXT("x")),Num(P,TEXT("y")),Num(P,TEXT("rx")),Num(P,TEXT("ry")),Num(P,TEXT("size"))});
        }
    }
    PlayArena=Str(State,TEXT("arena"),TEXT("court"));
    SetWeather(PlayArena);
    auto Prior=MoveTemp(Heroes);
    const auto& List=Array(State,TEXT("actors"));
    Heroes.Reset(List.Num());
    for(const auto& Val:List)
    {
        const auto& R=Val->AsObject();
        FBody& H=Heroes.AddDefaulted_GetRef();
        H.Stats=R;
        H.UID=Str(R,TEXT("uid"));H.Id=Str(R,TEXT("id"));H.Name=Str(R,TEXT("name"));
        H.Fx=Str(R,TEXT("fx")); H.Skill=Str(R,TEXT("skill"));
        H.Side=Num(R,TEXT("side"));H.Star=Num(R,TEXT("star"),1);H.Slot=Num(R,TEXT("slot"),-1);
        H.Cell=Num(R,TEXT("cell"));H.Boss=Flag(R,TEXT("boss"));H.Seed=Num(R,TEXT("seed"));
        H.X=Num(R,TEXT("x")); H.Y=Num(R,TEXT("y")); H.Size=Num(R,TEXT("size"),72);
        H.HP=Num(R,TEXT("hp")); H.MaxHP=FMath::Max(1.f,Num(R,TEXT("maxHp"),1));
        H.Mana=Num(R,TEXT("mana"));H.MaxMana=FMath::Max(1.f,Num(R,TEXT("maxMana"),100));H.Shield=Num(R,TEXT("shield"));
        H.Color=FParse::HexNumber(*Str(R,TEXT("color"),TEXT("#ffe199")).Right(6));
        H.Birth=View.Clock;
        H.StartX=H.X;H.StartY=H.Y;
        if(const auto* X=Prior.FindByPredicate([&](const FBody& P){return P.UID==H.UID&&P.Id==H.Id&&P.Side==H.Side;}))
        {
            H.Rig=X->Rig; H.Birth=X->Birth;
            if(Old==TEXT("prepare")&&Phase==Old)
            {
                H.StartX=X->X; H.StartY=X->Y;
                if(H.Cell!=X->Cell || H.Star!=X->Star)H.Changed=View.Clock;
            }
        }
        if(!H.Rig)H.Rig=MakeShared<FCast>();
    }
    if(!UpdateDetail(View.Quality))return false;
    if(Phase==TEXT("combat"))
    {
        const auto Tape=Child(State,TEXT("battle"));
        ReadBattle(Tape);
        EndTime=Num(Tape,TEXT("total"));
        FinalBlow=Num(Tape,TEXT("time"),EndTime);
        if(!Frames || EndTime<=0 || Heroes.IsEmpty())return false;
    }
    else EndTime=0;
    View.Time=0;View.Duration=EndTime;
    return true;
}

bool FScene::UpdateDetail(int32 Quality)
{
    const bool Detailed=Quality==2 || (Quality==1 && Heroes.Num()<=8);
    int32 Full=0;
    for(auto& H:Heroes)
    {
        if(!H.Rig->Init(Owner,CastInk.Get(),H.Id,Detailed))
        {
            UE_LOG(LogTemp,Error,TEXT("Could not load cast: %s"),*H.Id);
            return false;
        }
        Full+=int32(H.Rig->IsDetailed());
        H.Rig->SetVisible(StudyId.IsEmpty() && H.Visible);
    }
    ModelQuality=Quality;
    if(Phase==TEXT("combat"))UE_LOG(LogTemp,Display,TEXT("SHUIHU | %d/%d detailed actors"),Full,Heroes.Num());
    return true;
}

void FScene::Seek()
{
    Previous=-1;LastSound=-1;Shake=0;Trail.Clear();
}

FTransform FScene::Frame(FBody& H,int32 I,float Time,FPose& P,bool Save)
{
    float FramePos=FMath::Clamp(Time*Fps,0.f,float(Frames-1));
    const float Nearest=FMath::RoundToFloat(FramePos);
    if(FMath::Abs(FramePos-Nearest)<.00025f)FramePos=Nearest;
    const int32 N=FMath::FloorToInt(FramePos);
    const float T=FramePos-N;
    const auto* A=Tracks.GetData()+(I*Frames+N)*26;
    const auto* B=N+1<Frames?A+26:A;
    const auto Mix=[&](int32 K){return FMath::Lerp(A[K],B[K],T);};
    const auto PhaseAt=[&](int32 K)
    {
        if(A[K]<0 || B[K]<0 || FMath::Abs(B[K]-A[K])>.65f)return A[K];
        return Mix(K);
    };
    const float X=Mix(0),Y=Mix(1),Size=Mix(2),Lift=Mix(3);
    const float Yaw=A[4]+FMath::FindDeltaAngleRadians(A[4],B[4])*T;
    P.Time=Time; P.Seed=H.Seed;P.Walk=Mix(5);P.StridePhase=Mix(6);P.Attack=PhaseAt(7);P.Cast=PhaseAt(8);
    P.Hit=Mix(9);P.HitLag=Mix(10);P.HitSide=Mix(11);P.HitBack=Mix(12);P.Dead=PhaseAt(13);P.Win=Mix(14);
    P.ActionWeight=Mix(15);P.Chain=Mix(16);P.Exchange=Mix(17);P.CutPhase=PhaseAt(18);
    P.Turn=Mix(19);P.Land=Mix(20);P.Air=Mix(21);
    if(Save)
    {
        H.X=X;H.Y=Y;H.Size=Size;H.Lift=Lift;H.Yaw=Yaw;
        H.HP=A[22];H.Mana=A[23];H.Shield=A[24];H.Stun=A[25];
    }
    const float Sink=P.Dead<0?0.f:Smooth((P.Dead-.58f)*2.55f);
    return FTransform(FRotator(0,-FMath::RadiansToDegrees(Yaw),0),
        FloorAt(X,Y,Lift/CP+.7f-Sink*Size*.29f),FVector(Size*(1.f-.65f*Sink)));
}


void FScene::Animate(FView& View)
{
    const bool Battle=Frames>0;
    const bool Rebuild=Battle && (Previous<0 || View.Time<Previous || View.Time-Previous>.25f);
    const float From=Rebuild?FMath::Max(0.f,View.Time-.23f):Previous;
    const float Delta=View.Time-From;
    if(Rebuild)Trail.Clear();
    const int32 Steps=Battle && Delta>0?FMath::Clamp(FMath::CeilToInt(Delta*95),1,Rebuild?23:8):1;
    for(int32 I=0;I<Heroes.Num();++I)
    {
        auto& H=Heroes[I];
        if(!H.Rig)continue;
        FTransform World;
        FPose P;
        if(Battle)
        {
            World=Frame(H,I,View.Time,P,true);
            const bool Visible=P.Dead<.996f;
            if(H.Visible!=Visible)H.Rig->SetVisible(Visible);
            H.Visible=Visible;
            if(!Visible)continue;
            if(P.Dead<0 && (Rebuild || P.Attack>=0 || P.Cast>=0 || H.Pose.Attack>=0 || H.Pose.Cast>=0))
            {
                for(int32 J=1;J<Steps;++J)
                {
                    FPose Earlier;
                    const auto Transform=Frame(H,I,From+Delta*J/Steps,Earlier,false);
                    H.Rig->SampleEdges(Earlier,Transform,H.Edges);
                    Trail.Sample(H.UID,H.Edges,Earlier,H.Color,H.Side,H.Id);
                }
            }
        }
        else
        {
            P.Time=View.Clock;P.Seed=H.Seed;P.CutPhase=-1;
            const bool Bench=H.Cell>=56;
            const float T=Clamp01((View.Clock-H.Changed)/.25f);
            const float Rise=FMath::Sin(T*UE_PI);
            H.X=FMath::Lerp(H.StartX,Num(H.Stats,TEXT("x")),Smooth(T));
            H.Y=FMath::Lerp(H.StartY,Num(H.Stats,TEXT("y")),Smooth(T));
            H.Lift=Rise*21;
            H.Yaw=Bench?-.36f+(.5f-(H.Slot-28)/8.f)*.45f:
                H.Side?(H.X<800?.52f:-.52f):(H.X<800?2.62f:-2.62f);
            const float Select=H.Side==0 && H.Slot==View.Selected?.072f:0;
            const float T0=Smooth((View.Clock-H.Birth)/.23f);
            const float Scale=H.Size*(.82f+.18f*T0+Select+Rise*.065f);
            World=FTransform(FRotator(0,-FMath::RadiansToDegrees(H.Yaw),0),H.Point()+FVector(0,0,.5),FVector(Scale));
        }
        H.Pose=P;
        H.Rig->Update(P,World);
        if(Battle)
        {
            H.Rig->GetEdges(H.Edges);
            Trail.Sample(H.UID,H.Edges,P,H.Color,H.Side,H.Id);
        }
    }
    if(Battle)Trail.Draw(View.Time,View.Quality);
}

void FScene::UpdateCamera(FView& V,float Dt,float Width,float Height)
{
    if(Width<1||Height<1||!Camera)return;
    FShot Goal;
    Shot=Tracking;
    if(Frames>0 && V.Study<0)
    {
        Goal.Y=382;
        Goal.Zoom=1.03f;
        const FBody* Lead=Find(V.Focus);
        if(Lead && (!Lead->Visible || Lead->Pose.Dead>.66f))
        {
            V.Focus=INDEX_NONE;Lead=nullptr;
        }
        if(Lead)
        {
            // Follow the root on the ground rather than head bob, flashes or
            // weapon sockets. Briefly lead the camera towards an engaged rival.
            Goal.X=Lead->X;
            Goal.Y=Lead->Y-Lead->Size*.72f;
            Goal.Zoom=V.FocusZoom;
            const FEvent* Action=nullptr;
            for(const FEvent& E:Events)
            {
                if(E.Time>V.Time)break;
                if(E.Subject==V.Focus && E.Target!=V.Focus && V.Time<E.Impact+.55f &&
                   (E.Type==TEXT("attack") || E.Type==TEXT("cast")) && (E.Cut<0 || V.Time<E.Cut))Action=&E;
            }
            if(const auto* Other=Action?Find(Action->Target):nullptr)
            {
                const float Bias=.29f*Smooth((Action->Impact+.55f-V.Time)/.4f)*Smooth((V.Time-Action->Time)/.2f);
                Goal.X+=FMath::Clamp(Other->X-Lead->X,-310.f,310.f)*Bias;
                Goal.Y+=FMath::Clamp(Other->Y-Lead->Y,-155.f,155.f)*Bias;
            }
        }
        else if(V.Follow||DesiredZoom>1.f)
        {
            float X=0,Y=0,W=0,Low=1600,High=0,Top=900,Bottom=0;
            for(const auto& H:Heroes)
            {
                if(!H.Visible || H.HP<=0)continue;
                const float Weight=V.Follow?(H.Pose.Cast>=0?3.8f:H.Pose.Attack>=0?1.4f:1.f):1.f;
                X+=H.X*Weight;Y+=(H.Y-H.Size*.59f)*Weight; W+=Weight;
                Low=FMath::Min(Low,H.X-105);High=FMath::Max(High,H.X+105);
                Top=FMath::Min(Top,H.Y-H.Size*1.86f);Bottom=FMath::Max(Bottom,H.Y+58);
            }
            if(W>0)
            {
                const float Fit=FMath::Min(1490.f/FMath::Max(50.f,High-Low),668.f/FMath::Max(50.f,Bottom-Top));
                Goal.Zoom=FMath::Max(DesiredZoom,V.Follow?FMath::Clamp(Fit,1.07f,1.66f):1.f);
                Goal.X=FMath::Lerp((Low+High)*.5f,X/W,.27f);
                Goal.Y=FMath::Lerp((Top+Bottom)*.5f,Y/W,.23f)+7;
            }
        }
        const float Ease=1-FMath::Exp(-Dt*(Lead?7.8f:4.9f));
        if(Previous<0)Shot=Goal;
        Shot.X=FMath::Lerp(Shot.X,Goal.X,Ease);
        Shot.Y=FMath::Lerp(Shot.Y,Goal.Y,Ease);
        Shot.Zoom=FMath::Lerp(Shot.Zoom,Goal.Zoom,Ease);
        const float HX=800/Shot.Zoom,HY=377/Shot.Zoom;
        Shot.X=FMath::Clamp(Shot.X,HX,1600-HX);
        Shot.Y=FMath::Clamp(Shot.Y,HY-25.f,FMath::Max(HY-25.f,767.f-HY));
    }
    else if(V.Study>=0 && !V.StudyArt && V.Pose!=4)
    {
        // Keep the face under the same screen point as the field of view narrows.
        const float Target=FMath::Clamp(V.StudyZoom,1.f,V.Pose==5?1.6f:1.84f);
        Goal.Zoom=Target>1.f?FMath::Lerp(Shot.Zoom,Target,1.f-FMath::Exp(-Dt*16.f)):1.f;
        const float Dolly=1.f-1.f/Goal.Zoom;
        Goal.X+=(579.f-800.f)*Dolly;
        Goal.Y+=((V.Pose==5?448.f:223.f)-450.f)*Dolly;
        Shot=Goal;
    }
    else Shot=Goal;
    Tracking=Shot;

    const float Scale=FMath::Min(Width/1600,Height/900);
    Camera->GetCameraComponent()->SetOrthoWidth(Width/Scale/Shot.Zoom);
    const float Pulse=V.Paused||V.Quality==0?0:Shake;
    if(Frames && V.Study<0)
    {
        Shot.X+=Pulse*FMath::Sin(V.Time*84);
        Shot.Y+=Pulse*FMath::Cos(V.Time*73)*.74f;
    }
    Camera->SetActorLocation(FloorAt(Shot.X,Shot.Y)+FVector(-CP*3000,0,SP*3000));
}

void FScene::Flash(FVector Center,uint32 RGB,float Strength,float Radius)
{
    if(LampIndex>=LampBudget || Strength<=.02f)return;
    auto* L=Lamps[LampIndex++];
    L->SetWorldLocation(Center);
    L->SetAttenuationRadius(Radius);
    L->SetLightColor(FLinearColor::FromSRGBColor(FColor((RGB>>16)&255,(RGB>>8)&255,RGB&255)),false);
    L->SetIntensity(Strength);
    if(!L->IsVisible())L->SetVisibility(true);
}
void FScene::DimLamps()
{
    for(int32 I=LampIndex;I<Lamps.Num();++I)if(Lamps[I]->IsVisible())Lamps[I]->SetVisibility(false);
}
bool FScene::Show(const FString& Id)
{
    if(Id==StudyId)return true;
    Orbit=0;
    if(!Id.IsEmpty()&&!Figure.Show(Id))return false;
    StudyId=Id;
    if(Platform)
    {
        FTransform T=PlatformOrigin;
        if(!Id.IsEmpty())
        {
            // The presentation pedestal stays within the stone court instead of overlapping the stairs.
            T.SetScale3D(PlatformOrigin.GetScale3D()*1.012);
            T.SetLocation(FloorAt(800,415));
        }
        Platform->SetWorldTransform(T);
    }
    if(Id.IsEmpty())Figure.Hide();
    for(auto& H:Heroes)if(H.Rig)H.Rig->SetVisible(Id.IsEmpty()&&H.Visible);
    SetWeather(Id.IsEmpty()?PlayArena:TEXT("studio"));
    Seek();
    return true;
}

void FScene::Update(FView& V,float Dt,float Width,float Height,FSound& Audio)
{
    Ground.Reset();Air.Reset();
    LampIndex=0;
    LampBudget=V.Quality==0?0:V.Quality==1?3:6;
    if(V.Study>=0)
    {
        UpdateCamera(V,Dt,Width,Height);
        if(V.StudyArt)
        {
            Figure.Hide();
            DimLamps();Ground.Flush();Air.Flush();return;
        }
        Figure.Show(StudyId);
        Figure.Tick(V.StudyTime,V.Pose,V.Angle,Orbit,V.Quality);
        // Lamp positions follow the display scale, including the face camera.
        const bool Close=V.Pose==5;
        Flash(FloorAt(355,750,Close?840:544),0xffe5c4,Close?3.1f:2.6f,Close?1040:740);
        Flash(FloorAt(795,398,Close?796:478),0x84ccff,3.25f,Close?810:605);
        DimLamps();Ground.Flush();Air.Flush();
        return;
    }
    if(V.Quality!=ModelQuality)UpdateDetail(V.Quality);
    Animate(V);
    if(Frames>0)Fight(V,Audio);
    DimLamps();
    UpdateCamera(V,Dt,Width,Height);
    if(Frames>0 && V.Cameo && V.Quality>0)FollowCast(V);
    else if(Closeup)Closeup.Reset();
    GroundMarks(V);
    if(!Heroes.IsEmpty())Weather(V);
    Ground.Flush();Air.Flush();
    Previous=V.Time;
    LastClock=V.Clock;
}

bool FScene::Occupied(int32 Slot) const
{
    return Heroes.ContainsByPredicate([Slot](const FBody& H){return H.Side==0 && H.Slot==Slot;});
}

int32 FScene::SlotAt(float X,float Y,bool IncludeBody) const
{
    if(Cells.Num()!=65 || X<245 || X>1355 || Y<125 || Y>716)return -1;
    if(Y>=616)
    {
        const int32 I=FMath::RoundToInt((X-800)/110)+4;
        return I>=0&&I<9?I+28:-1;
    }
    float Best=1.08f;
    int32 Slot=-1;
    for(int32 I=28;I<56;I++)
    {
        const auto& P=Cells[I];
        const float A=FMath::Abs((X-P.X)/P.RX), B=FMath::Abs((Y-P.Y)/P.RY);
        const float D=FMath::Max(A,.5f*A+B);
        if(D<Best){Best=D;Slot=I-28;}
    }
    if(IncludeBody && !Occupied(Slot))
    {
        float Nearest=100;
        for(const auto& H:Heroes)
        {
            if(H.Side || H.Cell>=56)continue;
            const float Dx=FMath::Abs(X-H.X),Dy=H.Y-Y;
            if(Dx<.45f*H.Size && Dy>0 && Dy<1.35f*H.Size && Dy<Nearest){Nearest=Dy;Slot=H.Slot;}
        }
    }
    return Slot;
}

void FScene::Paint(FPaint& Page,const FView& V)
{
    if(V.Study>=0)return;
    if(Phase==TEXT("prepare")||Frames>0 || V.Panel==TEXT("formation"))
    {
        Labels(Page,V);
        if(Frames>0)CombatText(Page,V);
        if(Frames>0 && V.Cameo && V.Quality>0)DrawCast(Page,V);
    }
}
} // namespace Shuihu
