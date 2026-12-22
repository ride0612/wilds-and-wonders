#pragma once
#include "ShuihuScene.h"

namespace Shuihu::Projectiles
{
enum class EStyle { Plain, Goose, Swallow, Hook, Stone, Shell, Jade };

inline EStyle Style(const FString& Id)
{
    if(Id==TEXT("rime"))return EStyle::Goose;
    if(Id==TEXT("moon"))return EStyle::Swallow;
    if(Id==TEXT("swift"))return EStyle::Hook;
    if(Id==TEXT("falcon"))return EStyle::Stone;
    if(Id==TEXT("ember"))return EStyle::Shell;
    if(Id==TEXT("arrow"))return EStyle::Jade;
    return EStyle::Plain;
}

// Rebuild the entire streak from the absolute cue, including on seek and pause.
// The offset vanishes at both endpoints, including for the two outside arrows.
struct FPath
{
    FVector Start,End,Offset;
    FVector At(float T) const
    {
        return Start*(1.f-T)+End*T+Offset*(4.f*T*(1.f-T));
    }
};

inline void Draw(FBrush& Ink,FBrush& Air,EStyle Shot,const FVector& Start,const FVector& End,
    float P,float Since,float Lane,int32 Quality,bool Crowd)
{
    const bool Goose=Shot==EStyle::Goose,Swallow=Shot==EStyle::Swallow,Hook=Shot==EStyle::Hook;
    const bool Shell=Shot==EStyle::Shell,Stone=Shot==EStyle::Stone,Jade=Shot==EStyle::Jade;
    const uint32 Tint=Goose?0x2acaff:Swallow?0x983afa:Hook?0xc44dff:Shell?0xff4c12:Stone?0xff9831:0x15e199;
    const uint32 Edge=Goose?0xc0ffff:Swallow?0xffca8c:Hook?0xf5d4ff:Jade?0xbaffeb:0xffdf75;
    float Rise=Goose?57.f:Swallow?12.f:Hook?28.f:Shell?68.f:Stone?47.f:0.f;
    float Spread=Lane*(Hook?65.f:42.f);
    const float X=float(End.Y-Start.Y),Y=float(SP*(End.X-Start.X)+CP*(End.Z-Start.Z));
    const float DistanceSq=X*X+Y*Y;
    if(Swallow)
    {
        // A constant apex made a point-blank bolt climb away from the
        // crossbow rail. Limit the bend by the visible length of the shot.
        Rise=FMath::Min(Rise,.16f*FMath::Sqrt(DistanceSq));
    }
    else if(!Jade)
    {
        // A short, steep shot can pass its mark and double back on screen.
        // The derivative of 4t(1-t) spans [-4,4]. Limit the offset along
        // the shot to 21% so projected speed stays positive at both ends.
        const float Height=float(CP)*Rise;
        const float Along=FMath::Abs(Spread*X+Height*Y);
        const float BendSq=Spread*Spread+Height*Height;
        const float ForwardLimit=.21f*DistanceSq/FMath::Max(.001f,Along);
        const float ArcLimit=.42f*FMath::Sqrt(DistanceSq/FMath::Max(.001f,BendSq));
        const float Limit=FMath::Min(1.f,FMath::Min(ForwardLimit,ArcLimit));
        Spread*=Limit;
        Rise*=Limit;
    }
    // Only pull the middle of the path toward the orthographic camera. This
    // clears intervening shoulders without displacing the socket or the hit.
    const FVector Near(-CP,0,SP);
    const FPath Path{Start,End,FVector(0,Spread,Rise)+Near*82};
    const FVector Head=Path.At(P);
    const float Fade=1.f-Smooth(Since/.036f);
    const float Width=(Shell?15.f:Stone?9.f:Hook?4.f:Swallow?6.6f:6.f)*(Crowd?.87f:1.f);
    const float Span=(Hook||Jade?1.f:Goose?.58f:.49f)*Fade;
    const int32 Steps=Quality==0?5:Crowd?7:10;
    const FVector Across=FVector::CrossProduct(End-Start+Path.Offset*(4.f-8.f*P),Near).GetSafeNormal();
    const FVector Forward=FVector::CrossProduct(Near,Across);
    const float Scale=Smooth(P/.15f)*Fade*(Crowd?.89f:1.f);
    const auto Side=Across*Scale,Dir=Forward*Scale;
    // The swallow has a second pair of fletchings and two spiral strands.
    // Leave room in the additive pass for them and the receiving crescent.
    const float Light=Swallow?.52f:1.f;
    // A dark keyline keeps the edge visible on snow and in overlapping impact flashes.
    FVector Prev=Head;
    float LastTwist=0;
    for(int32 K=1;K<=Steps && P>0;++K)
    {
        const float T=float(K)/Steps,A=1.f-float(K-1)/Steps,B=1.f-T;
        const FVector Back=Path.At(P-FMath::Min(P,Span)*T);
        const float Begin=Light*Fade*A,Finish=Light*Fade*B;
        const float W=Hook?.52f+.48f*A:A,W2=Hook?.52f+.48f*B:B;
        const float Outline=Width+(Swallow?6.f:4.f),Wash=Width*(Swallow?2.67f:3.6f);
        Ink.Beam(Prev,Back,Outline*W,Outline*W2,0x17132e,.84f*Fade*A,.76f*Fade*B);
        Air.Beam(Prev,Back,Wash*W,Wash*W2,Tint,.28f*Begin,.24f*Finish);
        Air.Beam(Prev,Back,Width*W,Width*W2,Tint,.9f*Begin,.85f*Finish);
        const float Glint=Width*(Swallow?.41f:.34f);
        Air.Beam(Prev,Back,Glint*W,Glint*W2,Edge,Begin,Finish);
        if(Swallow || Goose || Shell)
        {
            const float Twist=Swallow?FMath::Sin(T*8.f-P*6.f):Shell?FMath::Cos(T*8.f+P*7.f):1.f;
            const float Next=Twist*Width*T*(Swallow?3.1f:2.3f);
            for(int Sign:{-1,1})
                Air.Beam(Prev+Side*(Sign*LastTwist),Back+Side*(Sign*Next),2.5f*A,2.5f*B,
                    Sign>0?Tint:Edge,Begin,Finish);
            LastTwist=Next;
        }
        Prev=Back;
    }
    Air.Disc(Head,Width*2+10,Tint,(Stone||Shell?.43f:.32f)*Fade*Light,true,1,12);
    if(!Shell && !Stone)Air.Disc(Head,Width+2,Edge,.56f*Fade*Light,true,1,10);

    if(Shell || Stone)
    {
        // Rotating facets for the thrown stone, incandescent rim for the iron shell.
        const int32 Sides=Shell?10:6;
        const float Radius=Shell?12.f:10.f;
        auto Rim=[&](int32 K)
        {
            const float Angle=6.283185f*K/Sides+P*6.f;
            return (Dir*FMath::Cos(Angle)+Side*FMath::Sin(Angle))*Radius;
        };
        FVector A=Rim(0);
        for(int32 K=1;K<=Sides;++K)
        {
            const auto B=Rim(K);
            Ink.Triangle(Head,Head+A,Head+B,Shell?0x2e1014:0x543421,Fade,Fade,Fade);
            Air.Triangle(Head,Head+A,Head+B,Shell?Tint:Edge,.06f*Fade,(K%2?.58f:.22f)*Fade,.1f*Fade);
            Air.Beam(Head+A,Head+B,2.8f,1.8f,Edge,Fade,Fade);
            A=B;
        }
    }
    else
    {
        const float Length=Hook?14.f:Swallow?17.f:Goose?36.f:45.f;
        const auto Nock=Head-Dir*Length;
        const float TipLight=Fade*Light;
        Air.Beam(Nock,Head,2.5f,3.2f,0xfffcd9,TipLight,TipLight);
        for(int Sign:{-1,1})
        {
            const auto Wing=Side*Sign;
            const auto Barb=Head-Dir*(Hook?10:15)+Wing*(Hook?9:6);
            Ink.Triangle(Head,Barb,Head-Dir*10,0x172744,Fade,Fade,Fade);
            Air.Triangle(Head,Barb,Head-Dir*10,Sign>0?Edge:Tint,TipLight,TipLight,.36f*TipLight);
            Air.Beam(Head,Barb,2.7f,.7f,Edge,TipLight,TipLight);
            if(Hook)
                Air.Beam(Barb,Barb+Dir*7-Wing*2,3.f,.1f,Edge,Fade,Fade);
            else
            {
                const auto Tip=Nock-Dir*(Swallow?17:9)+Wing*(Swallow?17:12);
                const auto Pin=Nock+Dir*(Swallow?4:12);
                Ink.Triangle(Pin+Dir*4,Nock-Dir*5,Tip,0x1b1534,.88f*Fade,Fade,.65f*Fade);
                Air.Triangle(Pin,Nock-Dir*2,Tip,Tint,.95f*TipLight,.88f*TipLight,.45f*TipLight);
                Air.Beam(Pin,Tip,3.2f,.2f,Edge,TipLight,.87f*TipLight);
                if(Swallow || Goose)
                {
                    const auto Fork=Tip-Dir*4-Wing*(Swallow?9:5);
                    Air.Beam(Nock-Dir*2,Fork,3.8f,.2f,Tint,TipLight,.73f*TipLight);
                    Air.Beam(Nock-Dir*2,Fork,1.2f,.2f,Edge,TipLight,.57f*TipLight);
                }
            }
        }
    }
    // Fragments stay attached to their own samples of the curve at every playback speed.
    const int32 Flecks=Quality==0?0:(Crowd?3:5)+(Shell?3:0);
    for(int32 K=0;K<Flecks;++K)
    {
        const float T=(K+1.f)/(Flecks+1.f);
        const auto Spark=Path.At(P-FMath::Min(P,Span)*T)+Side*((K%2?1:-1)*(7+T*Width*1.7f));
        Air.Beam(Spark,Spark-Dir*(5+12*T),2.2f,.1f,Edge,Fade*Light,.12f*Fade*Light);
        if(Goose || Jade)Air.Beam(Spark+Side*3,Spark-Side*3,.6f,1.4f,Edge,Fade,.35f*Fade);
    }
}
}
