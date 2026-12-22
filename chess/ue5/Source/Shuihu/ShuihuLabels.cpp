#include "ShuihuScene.h"

namespace Shuihu
{
namespace
{
// All callers use centre coordinates and half extents. A negative gap means
// overlap. Reserve the entire health / shield / mana strip, including its rim.
struct FReadoutRect
{
    float X,Y,RX,RY;
    float Gap(const FReadoutRect& B) const
    {
        return FMath::Max(FMath::Abs(X-B.X)-RX-B.RX,FMath::Abs(Y-B.Y)-RY-B.RY);
    }
};
using FReserved = TArray<FReadoutRect,TInlineAllocator<48>>;

float StripWidth(const FBody& H,bool Dense)
{
    return H.Boss ? 97.f : Dense ? 65.f : 77.f;
}

float PlaceStrip(float X,float Top,float Width,float NameW,FReserved& Busy)
{
    const float Above=NameW>0 ? 22.f : 2.f;
    const float Edge=FMath::Clamp(Top,82.f+Above,718.f);
    const float HalfHeight=(Above+13)*.5f;
    const float HalfWidth=FMath::Max(Width+4,NameW)*.5f;
    FReadoutRect Box{X,Edge-Above+HalfHeight,HalfWidth,HalfHeight};
    // Prefer the closest space above the actor. On the top rank try the
    // corresponding lower space as well, instead of entering the toolbar.
    for(int32 K=0;K<15;++K)
    {
        const float Y=Edge+((K+1)/2)*(K%2?-1:1)*(Above+15);
        if(Y-Above<82 || Y>718)continue;
        Box.Y=Y-Above+HalfHeight;
        bool Free=true;
        for(const auto& B:Busy)if(Box.Gap(B)<1.f){Free=false;break;}
        if(Free)break;
    }
    Busy.Add(Box);
    return Box.Y+Above-HalfHeight;
}

void PaintStrips(FPaint& P,const FView& V,const FScene& Scene,const TArray<FBody>& Heroes,
                 const FShot& Shot,bool Playing,FReserved& Busy)
{
    const bool Dense=Heroes.Num()>11;
    const bool LabelsOn=!Playing || V.Paused || V.Follow;
    const int32 HoverIndex=Scene.ActorAt(V);
    const FBody* Hover=Heroes.IsValidIndex(HoverIndex)?&Heroes[HoverIndex]:nullptr;
    if(!Playing)
    {
        P.Rect(288,622,1024,3,0xf8d484,.58f);
        P.Rect(288,625,1024,91,0x081726,.21f);
        for(int I=0;I<9;++I)
            if(!Scene.Occupied(28+I))P.Text(360+I*110,667,17,FString::FromInt(I+1),0xfed78b,1,.72f);
        if(V.Selected>=0 || V.Item>=0)
        {
            const bool Gear=V.Item>=0;
            const auto* Chosen=Heroes.FindByPredicate([&](const FBody& H){return !H.Side && H.Slot==V.Selected;});
            const FString Help=Gear?TEXT("点选己方好汉装备    ·    再选一件合成"):
                Chosen?Chosen->Name+TEXT("    ·    选择落位或交换位置"):TEXT("点选棋格");
            const float W=P.Width(18,Help)+48;
            P.Rect(800-W*.5f,79,W,34,0x061b29,.92f);
            P.Text(800,86,18,Help,0xffdf99,1);
        }
    }
    for(const auto& H:Heroes)
    {
        if(!H.Visible || H.Pose.Dead>=0 || H.HP<=0)continue;
        const bool Bench=H.Cell>=56&&!Playing;
        const bool Locked=Playing && Heroes.IsValidIndex(V.Focus) && &Heroes[V.Focus]==&H;
        const bool Selected=Playing?Locked:V.Selected>=0 && V.Selected==H.Slot && H.Side==0;
        const bool TagVisible=!Playing || Locked || Hover==&H || (!Dense && V.Paused);
        const uint32 Side=H.Side?0xff7566:0x69e9be;
        const auto Anchor=Shot.Project(H.Point(Locked?2.10f:1.79f));
        const float X=Anchor.X;
        float Y=FMath::Clamp(float(Anchor.Y)-5.f,Playing?85.f:80.f,Playing?729.f:682.f);
        if(X<15||X>1585)continue;
        if(Playing && V.Focus>=0 && (X<53 || X>1547))continue;
        if(Playing && (Anchor.Y>772 || Shot.Project(H.Ground()).Y<83))continue;
        const float W=Bench?49.f:StripWidth(H,Dense);
        const float Left=X-W*.5f;
        if(Playing)
        {
            const float Tag=TagVisible?P.Width(15,H.Name)+17+14*H.Star:0.f;
            Y=PlaceStrip(X,Y,W,Tag,Busy);
        }
        if(!Bench)
        {
            const float Height=Playing?7:6;
            const float HP=Clamp01(H.HP/H.MaxHP);
            const float Guard=Clamp01(H.Shield/H.MaxHP);
            P.Rect(Left-2,Y-2,W+4,Height+8,0x030d16,.97f);
            P.Rect(Left,Y,W,Height,0x451e24,.9f);
            P.Rect(Left,Y,W*HP,Height,Side);
            P.Rect(Left,Y,W*HP,1.5,0xf7ffec,.61f);
            for(float J=500;J<H.MaxHP;J+=500)P.Rect(Left+W*J/H.MaxHP,Y,1,Height,0x051220,.64f);
            if(Guard>0)P.Rect(Left,Y-1,W*Guard,3,0xb7edff);
            P.Rect(Left,Y+Height+1,W,3,0x123345);
            P.Rect(Left,Y+Height+1,W*Clamp01(H.Mana/H.MaxMana),3,0x43c7ff);
            if(H.Stun>0)P.Rect(Left,Y+Height+1,W*Clamp01(H.Stun/1.5f),3,0xffd36d);
        }
        if(TagVisible)
        {
            const bool Named=(LabelsOn&&!Dense) || Selected || Hover==&H || H.Boss;
            const float TY=Bench?Y+1:Y-22;
            const float NameW=Named?P.Width(15,H.Name)+10:0;
            const float Total=NameW+14*H.Star+7;
            const float X0=X-Total*.5f;
            P.Rect(X0,TY,Total,20,0x09141c,.94f);
            P.Rect(X0,TY,1.5f,20,Selected?0xffd77b:Side);
            if(Named)P.Text(X0+6,TY+1,15,H.Name,Selected?0xffdb89:0xfff1c7);
            for(int Star=0;Star<H.Star;++Star)
            {
                const float SX=X0+NameW+10+Star*14;
                const uint32 C=H.Star==1?0xe9edda:H.Star==2?0x97e5ff:0xffcd59;
                P.Line(SX-4,TY+10,SX,TY+5,C,1,2.3f);P.Line(SX,TY+5,SX+4,TY+10,C,1,2.3f);
                P.Line(SX+4,TY+10,SX,TY+15,C,1,2.3f);P.Line(SX,TY+15,SX-4,TY+10,C,1,2.3f);
                P.Rect(SX-1,TY+9,2,2,C);
            }
        }
        if(!Playing)
        {
            const auto& Gear=Array(H.Stats,TEXT("items"));
            for(int32 J=0;J<Gear.Num();++J)
            {
                const float U=Left+W+4;
                P.Rect(U-1,Y+19*J-1,19,19,0x08101c);
                P.Image(TEXT("items/")+Gear[J]->AsString(),U,Y+19*J,17,17);
            }
        }
    }
    if(Hover && (Playing ? V.Paused : Hover->Side>0) && V.MouseY<698)
    {
        const auto& H=*Hover;
        constexpr float Width=250,Height=139;
        const float X=FMath::Clamp(V.MouseX+(V.MouseX>1050?-Width-26.f:26.f),240.f,1354.f-Width);
        const float Y=FMath::Clamp(V.MouseY-69,97.f,527.f);
        Busy.Add({X+Width*.5f,Y+Height*.5f,Width*.5f,Height*.5f});
        P.Rect(X,Y,Width,Height,0x06151f,.96f);
        P.Rect(X,Y,3,Height,H.Side?0xff776a:0x6eeac0);
        P.Image(TEXT("heroes/")+H.Id,X+11,Y+13,74,50);
        P.Text(X+96,Y+12,22,H.Name,0xffe6ae);
        P.Text(X+96,Y+41,16,H.Skill,0xf3ecd9);
        const FString Life=FString::Printf(TEXT("气血  %d / %d"),FMath::RoundToInt(H.HP),FMath::RoundToInt(H.MaxHP));
        const FString Shield=FString::Printf(TEXT("护盾  %d"),FMath::RoundToInt(H.Shield));
        const FString Mana=FString::Printf(TEXT("法力  %d / %d"),FMath::RoundToInt(H.Mana),FMath::RoundToInt(H.MaxMana));
        const float Scale=FMath::Min(1.f,(Width-38)/(P.Width(16,Mana)+P.Width(16,Shield)));
        P.Text(X+13,Y+77,17,Life,0xabf3e7);
        P.Text(X+13,Y+107,16*Scale,Shield,0x9ce5ff);
        P.Text(X+Width-13,Y+107,16*Scale,Mana,0xaddaff,2);
    }
}

// Choose a lane once. Crossing another actor must not move a caption.
struct FCaption
{
    FReadoutRect Bounds{};
    int32 Subject=-1;
    float OriginX=0,OriginY=0;
    FString Text,Shield;
    float Start=0,End=0,Travel=0,Size=0,TextWidth=0,ShieldWidth=0;
    uint32 Color=0;
    bool Cast=false;

    void Paint(FPaint& P,const FShot& Shot,const FBody& H,float Now,FReserved& Busy,bool Locked) const
    {
        const float Age=Clamp01((Now-Start)/(End-Start));
        // Zoom the point of impact, never the type or the spacing. Cast names
        // follow their owners even through a lunge or a change of camera.
        const float AX=Cast?H.X:OriginX;
        const float AY=Cast?H.Y-H.Lift-H.Size*float(CP)*(Locked?2.10f:1.79f):OriginY;
        const float X=800+(AX-Shot.X)*Shot.Zoom+(Bounds.X-OriginX);
        const float Y=450+(AY-Shot.Y)*Shot.Zoom+(Bounds.Y-OriginY)+Travel*(.5f-Smooth(Age));
        const FReadoutRect Box{X,Y,Bounds.RX,Bounds.RY-Travel*.5f};
        float Gap=FMath::Min(FMath::Min(X,1600-X)-Box.RX,FMath::Min(Y-78,730-Y)-Box.RY);
        for(const auto& B:Busy)Gap=FMath::Min(Gap,Box.Gap(B));
        if(Gap<=0)return;
        // A moving health bar or an open tooltip can enter a reserved lane.
        // Fade the affected glyphs locally, without displacing other numbers.
        const float Alpha=Smooth(Gap/6)*Smooth((1-Age)*3)*Smooth(Age*16+.4f);
        if(Alpha<.02f)return;
        Busy.Add(Box);
        if(Cast)
        {
            P.Rect(X-Bounds.RX,Y-13,Bounds.RX*2,25,0x071c29,.94f*Alpha);
            P.Rect(X-Bounds.RX,Y+11,Bounds.RX*2,2,Color,Alpha);
            P.Text(X,Y-11,Size,Text,0xffefbd,1,Alpha);
            return;
        }
        const float S=Size*(1+.09f*FMath::Exp(-Age*11));
        // Put the HP number next to the target and the smaller shield loss
        // on the outside, even when a wide caption is placed on the left.
        const float Side=Bounds.X<OriginX?-1.f:1.f;
        const float CX=X-Side*ShieldWidth*.5f;
        P.Text(CX+1,Y-S*.56f+1,S,Text,0x200f16,1,Alpha);
        P.Text(CX,Y-S*.56f,S,Text,Color,1,Alpha);
        if(ShieldWidth>0)
        {
            const float SX=X+Side*(TextWidth*.5f+2);
            P.Text(SX+1,Y-8,16,Shield,0x081b2a,1,Alpha);
            P.Text(SX,Y-9,16,Shield,0x9ce5ff,1,Alpha);
        }
    }
};

struct FCaptionTrack
{
    TWeakPtr<FJsonObject> Source;
    TArray<FCaption> Active;
    int32 Cursor=0;
    float Previous=-1;

    void Sample(FPaint& P,const TArray<FBody>& Heroes,const TArray<FEvent>& Events,
                const TArray<float>& Tracks,int32 Frames,int32 Fps,float Now)
    {
        if(Source.Pin().Get()!=Heroes[0].Stats.Get() || Now<Previous)
        {
            Source=Heroes[0].Stats;
            Active.Reset();
            Cursor=0;
        }
        Previous=Now;
        const bool Dense=Heroes.Num()>11;
        while(Cursor<Events.Num() && Events[Cursor].Time<=Now)
        {
            const int32 First=Cursor;
            const float At=Events[First].Time;
            while(Cursor<Events.Num() && Events[Cursor].Time==At)++Cursor;
            // Process in tape order even after seeking. Layout at the hit frame
            // is independent of frame rate and later camera pans.
            Active.RemoveAll([At](const FCaption& C){return C.End<=At;});
            FReserved Reserved;
            const int32 Frame=FMath::Clamp(FMath::RoundToInt(At*Fps),0,Frames-1);
            const auto SampleAt=[&](int32 Unit){return Tracks.GetData()+(Unit*Frames+Frame)*26;};
            for(int32 I=0;I<Heroes.Num();++I)
            {
                const auto* A=SampleAt(I);
                if(A[22]<=0 || A[13]>=0)continue;
                const float Bar=A[1]-A[3]-A[2]*float(CP)*1.79f;
                // Small battles reveal names on pause. Keep room even while
                // moving so pausing cannot swallow an entire cast banner.
                Reserved.Add({A[0],Bar-(Dense?0.f:10.f),StripWidth(Heroes[I],Dense)*.5f+3,Dense?8.f:18.f});
            }
            for(const auto& C:Active)Reserved.Add(C.Bounds);
            // Give casts first choice, then damage, finally recovery and shields.
            for(int32 Pass=0;Pass<3;++Pass)
            for(int32 I=First;I<Cursor;++I)
            {
                const auto& E=Events[I];
                const bool Cast=E.Type==TEXT("cast"),Hit=E.Type==TEXT("damage");
                const bool Heal=E.Type==TEXT("heal"),Guard=E.Type==TEXT("shield");
                if((Cast?0:Hit?1:Heal||Guard?2:-1)!=Pass || !Heroes.IsValidIndex(E.Subject))continue;
                const auto& H=Heroes[E.Subject];
                if((Cast && H.Skill.IsEmpty()) || (Dense && Heal && E.Amount<35))continue;
                int32 Amount=E.Amount,Blocked=E.Blocked;
                bool Crit=E.Crit,Large=E.Kind==TEXT("skill");
                if(Hit)
                {
                    // Trait and attack packets can land on the very same tick.
                    // Coalesce only simultaneous hits, never reveal the next one.
                    bool Done=false;
                    for(int32 J=First;J<Cursor;++J)
                    {
                        const auto& Other=Events[J];
                        if(J==I || Other.Subject!=E.Subject || Other.Type!=E.Type)continue;
                        if(J<I){Done=true;break;}
                        Amount+=Other.Amount;Blocked+=Other.Blocked;
                        Crit|=Other.Crit;Large|=Other.Kind==TEXT("skill");
                    }
                    if(Done)continue;
                }
                FCaption C;
                C.Cast=Cast; C.Start=At;
                if(Cast)
                {
                    C.Text=H.Skill; C.Size=17; C.Color=H.Color;
                    C.End=E.Cut<0?At+.75f:FMath::Min(E.Cut,At+.75f);
                    if(C.End<=At)continue;
                    C.Travel=10;
                    C.Bounds.RX=.5f*P.Width(C.Size,C.Text)+10;
                    C.Bounds.RY=15+C.Travel*.5f;
                }
                else
                {
                    // combat.js hurt(): amount includes shield absorption.
                    // Blue signed values describe shield change, never HP loss.
                    const int32 Life=Hit ? FMath::Max(0,Amount-Blocked) : Amount;
                    if(Amount<=0)continue;
                    const bool Absorbed=Hit && Life==0;
                    C.Text=Absorbed ? TEXT("盾-")+FString::FromInt(Blocked) :
                        (Heal?TEXT("+"):Guard?TEXT("盾+"):TEXT(""))+FString::FromInt(Life);
                    C.Color=Heal?0x91ffaf:Guard||Absorbed?0x9ce5ff:Crit?0xffc767:Large?0xffe19c:H.Side?0xfff2d3:0xff9b8d;
                    C.Size=Absorbed?17.f:Guard||Heal?18.f:Crit?29.f:Large?25.f:20.f;
                    C.End=At+(Absorbed?.46f:Crit||Large?.65f:.52f);
                    C.Travel=Dense?17.f:23.f;
                    C.TextWidth=P.Width(C.Size*1.09f,C.Text);
                    if(Hit && Life>0 && Blocked>0)
                    {
                        C.Shield=TEXT("盾-")+FString::FromInt(Blocked);
                        C.ShieldWidth=P.Width(16,C.Shield)+5;
                    }
                    C.Bounds.RX=(C.TextWidth+C.ShieldWidth)*.5f+3;
                    C.Bounds.RY=C.Size*.64f+3+C.Travel*.5f;
                }

                const auto* A=SampleAt(E.Subject);
                const float AX=A[0],AY=A[1]-A[3]-A[2]*float(CP)*(Cast?1.79f:1.06f);
                C.Subject=E.Subject; C.OriginX=AX; C.OriginY=AY;
                const float Dir=AX<800?-1.f:1.f;
                float Best=1.e9f;
                for(int32 Lane=0;Lane<(Cast?3:5);++Lane)
                for(int32 Row=0;Row<(Cast?2:5);++Row)
                {
                    const int32 Sign=Lane%2?1:-1;
                    const float Offset=Cast?(Lane==0?0.f:42.f):Lane==4?0.f:(Lane/2)*34.f+38.f;
                    const float DX=Offset*Dir*Sign;
                    const float DY=Cast?(Dense?-34.f:-53.f)-Row*26.f:((Row+1)/2)*(Row%2?-1:1)*31.f;
                    FReadoutRect Box{AX+DX,AY+DY,C.Bounds.RX,C.Bounds.RY};
                    float Cost=FMath::Abs(DX)+FMath::Abs(DY)*(Cast?2.f:1.3f)+Lane*.25f;
                    if(!Cast && Lane==4)Cost+=81.f;
                    if(Box.Y-Box.RY<26 || Box.Y+Box.RY>650)Cost+=500;
                    if(Cost>=Best)continue;
                    for(const auto& B:Reserved)
                    {
                        const float Gap=Box.Gap(B);
                        if(Gap<5)Cost+=(5-Gap)*12;
                        if(Cost>=Best)break;
                    }
                    if(Cost<Best){Best=Cost;C.Bounds=Box;}
                }
                Reserved.Add(C.Bounds);
                Active.Add(MoveTemp(C));
            }
        }
        Active.RemoveAll([Now](const FCaption& C){return C.End<=Now;});
    }
};
}

void FScene::Labels(FPaint& P,const FView& V)
{
    if(Frames>0)return;
    FReserved Busy;
    PaintStrips(P,V,*this,Heroes,Shot,false,Busy);
}

void FScene::CombatText(FPaint& P,const FView& V)
{
    if(Frames<=0 || Heroes.IsEmpty())return;
    FReserved Busy;
    // Tracking excludes the brief hit shake added to the 3D camera.
    PaintStrips(P,V,*this,Heroes,Tracking,true,Busy);
    if(V.Paused || (V.MouseX>=576 && V.MouseX<994 && V.MouseY>=7 && V.MouseY<68))
    {
        for(int32 Side=0;Side<2;++Side)
        {
            int32 Count=0;
            for(const auto& H:Heroes)if(H.Side==Side)++Count;
            const float Radius=(58+Count*49)*.5f;
            Busy.Add({Side?1472.f:128.f,106+Radius,109,Radius});
        }
    }
    // The readout holds only a weak identity for the currently displayed tape.
    static FCaptionTrack Captions;
    Captions.Sample(P,Heroes,Events,Tracks,Frames,Fps,V.Time);
    for(const auto& C:Captions.Active)C.Paint(P,Tracking,Heroes[C.Subject],V.Time,Busy,V.Focus==C.Subject);
}
}
