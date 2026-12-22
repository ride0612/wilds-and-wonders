#pragma once
#include "ShuihuWire.h"
#include "ShuihuPaint.h"
#include "ShuihuCast.h"
#include "ShuihuTrail.h"
#include "ShuihuStudy.h"
#include "UObject/StrongObjectPtr.h"

class UProceduralMeshComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class ACameraActor;
class UDirectionalLightComponent;
class UStaticMeshComponent;
class UPointLightComponent;

namespace Shuihu
{
class FSound;
class FScene;

// The painted scroll is 1600x800, cropped 29px at the top in the original court.
constexpr double SP=.6018150231520483, CP=.7986355100472928;
inline FVector FloorAt(float X,float Y,double Height=0) {return FVector((371.-Y)/SP,X-800.,Height);}
inline FVector ScreenAxis(double X,double Y) {return FVector(-Y*SP,X,-Y*CP);}
inline float Clamp01(float X){return FMath::Clamp(X,0.f,1.f);}
inline float Smooth(float V){const auto A=Clamp01(V);return A*A*(3-2*A);}

struct FCell
{
    float X=0,Y=0,RX=0,RY=0,Size=0;
};
struct FBody
{
    TSharedPtr<FCast> Rig;
    FRecord Stats;
    FString UID,Id,Name,Skill,Fx;
    uint32 Color=0xffffff;
    int32 Side=0,Slot=-1,Cell=0,Star=1;
    float Seed=0,MaxHP=1,MaxMana=1;
    float X=0,Y=0,Size=75,Lift=0,Yaw=0,HP=1,Mana=0,Shield=0,Stun=0;
    float StartX=0,StartY=0,Birth=0,Changed=-100;
    bool Boss=false,Visible=true;
    FPose Pose;
    TArray<FEdge> Edges;
    FVector Ground() const {return FloorAt(X,Y);}
    FVector Point(float Height=0) const {return FloorAt(X,Y,Lift/CP+Size*Height);}
};
struct FEvent
{
    FString Type,Fx,Kind;
    int32 Subject=-1,Source=-1,Target=-1,Amount=0,Blocked=0;
    float Time=0,Release=0,Impact=0,Cut=-1,Duration=0,Travel=0;
    bool Crit=false,Leap=false;
    TArray<int32> Targets;
};
struct FShot
{
    float X=800,Y=450,Zoom=1;
    FVector2D Project(const FVector& P) const
    {
        return {800+(P.Y+800-X)*Zoom,450+(371-P.X*SP-P.Z*CP-Y)*Zoom};
    }
};

class FBrush
{
    UProceduralMeshComponent* Mesh=nullptr;
    TArray<FVector> Points;
    TArray<int32> Indices;
    TArray<FColor> Colors;
    void Vertex(const FVector& P,uint32 C,float A);
public:
    void Init(AActor* Owner,UMaterialInterface* Material,int32 Priority);
    void Reset();
    void Flush();
    void Release();
    void Triangle(const FVector& A,const FVector& B,const FVector& C,uint32 Color,float X,float Y,float Z);
    void Beam(const FVector& A,const FVector& B,float W,float W2,uint32 Color,float S,float E);
    void Ring(const FVector& P,float R,float Width,uint32 Color,float Alpha,float From=0,float Span=6.283185f,int32 Count=36);
    void Disc(const FVector& P,float R,uint32 Color,float Alpha,bool Face=false,float Aspect=1.f,int32 Count=24);
};

class FScene
{
    struct FCloseup;
    TSharedPtr<FCloseup> Closeup;
    void FollowCast(const FView& V);
    void DrawCast(FPaint& Page,const FView& V);
    AActor* Owner=nullptr;
    ACameraActor* Camera=nullptr;
    TStrongObjectPtr<UMaterialInterface> Ink;
    TStrongObjectPtr<UMaterialInterface> CastInk;
    TStrongObjectPtr<UMaterialInterface> Brush;
    TStrongObjectPtr<UMaterialInterface> Spark;
    TArray<UPointLightComponent*> Lamps;
    int32 LampIndex=0;
    int32 LampBudget=0;
    void Flash(FVector Center,uint32 RGB,float Strength,float Radius);
    void DimLamps();
    FStudy Figure;
    FString StudyId;
    FString PlayArena;
    UMaterialInstanceDynamic* Scroll=nullptr;
    UStaticMeshComponent* Platform=nullptr;
    FTransform PlatformOrigin;
    UDirectionalLightComponent *Sun=nullptr,*River=nullptr,*Rim=nullptr;
    FBrush Ground,Air;
    FTrail Trail;
    TArray<FCell> Cells;
    TArray<FBody> Heroes;
    TArray<FEvent> Events;
    TArray<float> Tracks;
    FString Phase,Arena;
    float Previous=-1,LastSound=-1,LastClock=0,Transition=-1;
    int32 Frames=0,Fps=30,ModelQuality=-1;
    bool UpdateDetail(int32 Quality);
    FShot Shot,Tracking;
    float DesiredZoom=1;
    float Shake=0;
    float EndTime=0,FinalBlow=0;
    void SetWeather(const FString& Name);
    void ReadBattle(const FRecord& Tape);
    FTransform Frame(FBody& Unit,int32 I,float Time,FPose& Pose,bool Store);
    void Animate(FView& View);
    void UpdateCamera(FView& View,float Dt,float Width,float Height);
    void GroundMarks(FView& View);
    void JumpTrail(const FEvent& Event,float Age,int32 Quality);
    void Fight(FView& View,FSound& Audio);
    void Weather(const FView& View);
    void Labels(FPaint& Canvas,const FView& View);
    void CombatText(FPaint& Canvas,const FView& View);
    const FBody* Find(int32 I) const {return Heroes.IsValidIndex(I)?&Heroes[I]:nullptr;}
public:
    bool Init(UWorld* World,APlayerController* Player);
    void Shut();
    bool Apply(const FRecord& State,FView& View);
    void Update(FView& View,float Dt,float Width,float Height,FSound& Audio);
    void Paint(FPaint& Page,const FView& View);
    int32 SlotAt(float X,float Y,bool IncludeBody=true) const;
    int32 ActorAt(const FView& V) const;
    int32 HeroIndex(const FString& Id) const
    {
        return Heroes.IndexOfByPredicate([&Id](const FBody& H){return H.Id==Id;});
    }
    bool Occupied(int32 Slot) const;
    void Seek();
    bool Show(const FString& Id);
    float Orbit=0;
    void Zoom(float Steps){DesiredZoom=FMath::Clamp(DesiredZoom+Steps*.12f,1.f,1.9f);}
    int32 DetailCount() const
    {
        int32 N=0;
        for(const auto& H:Heroes)if(H.Rig && H.Rig->IsDetailed())++N;
        return N;
    }
    int32 Count() const {return Heroes.Num();}
    int32 Live() const {int32 N=0;for(const auto& H:Heroes)if(H.HP>0)++N;return N;}
};
}
