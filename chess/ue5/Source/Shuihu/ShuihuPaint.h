#pragma once
#include "CoreMinimal.h"

class UTexture;

namespace Shuihu
{
namespace BattleTrack
{
    constexpr float Left = 481.f, Width = 815.f, Y = 854.f;
    inline float Fraction(float X) { return FMath::Clamp((X-Left)/Width,0.f,1.f); }
    // Shipping builds can turn a single-precision division into a multiply
    // by a rounded reciprocal. Round only after mapping to the battle clock.
    inline float Seconds(int32 Ticks,int32 Rate=1000) { return float(double(Ticks)/double(Rate)); }
}

struct FView
{
    float MouseX=-1, MouseY=-1, Time=0, Duration=0, Clock=0, Speed=1;
    int32 Selected=-1, Item=-1, Page=0, Quality=1;
    bool Paused=false, Follow=false, Muted=false, Fullscreen=false;
    int32 Focus=INDEX_NONE;
    float FocusZoom=2.28f;
    FString Toast, Panel;
    int32 Study=-1,Pose=0,Angle=0;
    float StudyTime=0,StudySpeed=1,StudyZoom=1;
    bool Still=false,StudyArt=false,Cameo=true;
    float StudyArtRatio=0;
};

struct FPaint
{
    virtual ~FPaint()=default;
    virtual void Capture(UTexture*,float,float,float,float) {}
    virtual void Rect(float X,float Y,float W,float H,uint32 RGB,float Alpha=1)=0;
    virtual void Line(float X1,float Y1,float X2,float Y2,uint32 RGB,float Alpha=1,float Thickness=1)=0;
    virtual void Text(float X,float Y,float Size,const FString& S,uint32 RGB,int Align=0,float Alpha=1)=0;
    virtual float Width(float Size,const FString& S)=0;
    virtual void Image(const FString& Key,float X,float Y,float W,float H,float A=1,float U=0,float V=0,float UL=1,float VL=1)=0;
    virtual void Button(float X,float Y,float W,float H,const FString& Action,int32 N=-1,int32 M=-1,const FString& Id=TEXT(""))=0;
};
}
