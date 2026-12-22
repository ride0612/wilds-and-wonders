#include "ShuihuScene.h"
#include "ShuihuSound.h"
#include "ShuihuSkills.h"
#include "ShuihuProjectiles.h"

namespace Shuihu
{
static FVector ArcOffset(float A,float R)
{
    return FVector(0,FMath::Cos(A)*R,FMath::Sin(A)*R*.83f)+FVector(FMath::Sin(A)*R*.56f,0,0);
}
static FVector Radial(float A,float R)
{
    return FVector(FMath::Sin(A)*R,FMath::Cos(A)*R,0);
}
static uint32 HeroInk(const FBody& H)
{
    if(H.Id==TEXT("wolf")||H.Id==TEXT("rime"))return 0x94e7ff;
    if(H.Id==TEXT("ember"))return 0xff7138;
    if(H.Id==TEXT("frost"))return 0xc2acff;
    if(H.Fx==TEXT("heal"))return 0x75ffb7;
    if(H.Fx==TEXT("ward"))return 0x64dcff;
    return H.Color;
}

// Keep healing low on the silhouette. The rising jade leaves use the event
// index for their phase so concurrent heals do not stamp the same shape.
static void HealLeaves(FBrush& Ground,FBrush& Air,const FVector& Foot,float Size,float T,int32 Seed,int32 Count)
{
    const float Phase=.86f*Seed;
    const float Wash=(1-Smooth(T))*.47f;
    Ground.Disc(Foot,Size*(.55f+.23f*T),0x31c9a1,Wash,false,1,12);
    Ground.Ring(Foot,Size*(.43f+.25f*Smooth(T)),1.9f,0x80efbe,Wash,Phase+1.76f*T,3.65f,15);
    for(int32 K=0;K<Count;++K)
    {
        const float U=Clamp01((T-K*.062f)/(1.f-K*.062f));
        const float Bright=Smooth((U+.025f)/.21f)*(1-Smooth((U-.38f)/.62f));
        if(Bright<.004f)continue;
        const float A=Phase+K*UE_TWO_PI/Count+U*1.29f;
        const float Tilt=FMath::Cos(A+.42f);
        const float Length=Size*(.079f+.021f*(K%2))*(.71f+.29f*Bright);
        const auto P=Foot+Radial(A,Size*(.57f+.09f*FMath::Sin(4.5f*U+K)))+
                     FVector(0,0,Size*(.07f+U*(1.24f-.124f*(K%2))));
        const auto Tip=ScreenAxis(Length*Tilt,-Length*.86f);
        const auto Vein=ScreenAxis(.36f*Length,.31f*Length*Tilt);
        Ground.Triangle(P-Tip,P+Tip,P-Vein*1.25f,0x006965,Bright*.04f,Bright*.88f,Bright*.84f);
        Air.Triangle(P-Tip,P+Tip,P+Vein,0x6fffb7,0,Bright*.52f,Bright*.25f);
        Air.Triangle(P-Tip,P-Vein,P+Tip,0x18d7c0,0,Bright*.11f,Bright*.23f);
        Air.Beam(P-Tip*1.77f,P+Tip,.27f,1.25f,0xd5ffbb,0,Bright*.5f);
    }
}

// The two opening leaps cross in screen space. Keep the centre of each
// silhouette clear and draw short, team-coloured strokes from the recorded
// path. Sampling the same track as the actor also works on a backwards seek.
void FScene::JumpTrail(const FEvent& Event,float Age,int32 Quality)
{
    const float Duration=Event.Duration;
    if(Duration<=0 || Age<0 || Age>=Duration+.235f)return;
    FBody& H=Heroes[Event.Subject];
    if(!H.Visible || !H.Rig || H.Pose.Dead>=0)return;
    const uint32 Hue=H.Side?0xff814a:0x49ecd5;
    const uint32 Glint=H.Side?0xffe3a2:0xd1fff2;
    const float S=H.Size;
    const auto Sample=[&](float Offset)
    {
        FPose Pose;
        return Frame(H,Event.Subject,Event.Time+Offset,Pose,false).GetTranslation();
    };
    const auto Start=Sample(0),End=Sample(Duration);
    const auto Forward=(End-Start).GetSafeNormal2D();
    const FVector Across(-Forward.Y,Forward.X,0);
    const float Finish=Age-Duration;
    const float Wind=Smooth(Age/.105f)*(1-Smooth((Finish+.061f)/.102f));
    if(Wind>.001f)
    {
        const float Last=FMath::Min(Age,Duration),Span=FMath::Min(Last,.155f);
        const int32 Steps=Quality==0?7:12;
        FVector Prior[2];
        float Width[2]={},Alpha[2]={};
        for(int32 J=0;J<=Steps;++J)
        {
            const float T=J/float(Steps),At=Last-Span*(1-T);
            FPose Pose;
            const auto World=Frame(H,Event.Subject,Event.Time+At,Pose,false);
            FVector Heels[2];
            if(!H.Rig->SampleHeels(Pose,World,Heels))break;
            // Spread the wake on the outer side of each boot. A smooth
            // projection lets the feet change places during the landing turn.
            const float Spread=FMath::Clamp(float(FVector::DotProduct(Heels[1]-Heels[0],Across))/
                FMath::Max(.135f*S,1.f),-1.f,1.f);
            for(int32 K=0;K<2;++K)
            {
                const float U=K?Clamp01((T-.24f)/.76f):T;
                const float Fan=FMath::Sin(UE_PI*U);
                const float W=S*(.018f+.046f*Fan)*U*(K?.73f:1.f);
                const float Opacity=Wind*Smooth(U*1.3f)*(.74f-.32f*Smooth((U-.7f)/.3f))*(K?.81f:1.f);
                const auto B=Heels[K]+Across*(Spread*S*(K?.186f:-.258f)*Fan)+
                    FVector(0,0,S*(K?.041f:.132f)*Fan*(1-U));
                if(J)
                {
                    const auto& A=Prior[K];
                    Air.Beam(A,B,Width[K]*2.8f,W*2.8f,Hue,Alpha[K]*.24f,Opacity*.24f);
                    Air.Beam(A,B,Width[K],W,Hue,Alpha[K],Opacity);
                    if(Quality)Air.Beam(A,B,Width[K]*.39f,W*.39f,Glint,Alpha[K]*.91f,Opacity*.91f);
                }
                Prior[K]=B;Width[K]=W;Alpha[K]=Opacity;
            }
        }
    }
    // Anchor the two pulses to the take-off and landing cells. Flecks fall
    // back to the court on ballistic arcs before the first melee impact.
    const bool Landing=Finish>=0;
    const float PulseAge=Landing?Finish/.235f:Age/.18f;
    if(PulseAge>=1)return;
    const float FlashWeight=Smooth(PulseAge/.13f)*(1-Smooth((PulseAge-.15f)/.85f));
    const float Fade=FlashWeight*(Landing?1.f:.65f);
    const auto Root=(Landing?End:Start)+FVector(0,0,2.6);
    const float Radius=S*(.18f+.57f*(1-FMath::Square(1-PulseAge)));
    Flash(Root+FVector(0,0,S*.44f),Hue,2.18f*Fade,1.58f*S);
    Ground.Disc(Root,Radius,Hue,.33f*Fade);
    const float Angle=FMath::Atan2(Forward.X,Forward.Y);
    for(int32 K=0;K<2;++K)
    {
        const float A=Angle+K*UE_PI+.39f*PulseAge;
        Ground.Ring(Root,Radius,5.5f,Hue,Fade*.41f,A,2.11f,11);
        Ground.Ring(Root,Radius*.97f,1.8f,Glint,Fade*.94f,A+.16f,1.76f,10);
    }
    const int32 Count=4+2*Quality;
    for(int32 K=0;K<Count;++K)
    {
        const auto Out=Radial(Angle+K*UE_TWO_PI/Count+.19f*FMath::Sin(11.f*K),S);
        const float Lift=(.16f+.095f*(K%3))*(Landing?1.f:.71f);
        const auto Fleck=[&](float T)
        {
            return Root+Out*(.21f+T*(.47f+.064f*(K%4)))+FVector(0,0,4*S*Lift*T*(1-T));
        };
        Air.Beam(Fleck(FMath::Max(0.f,PulseAge-.16f)),Fleck(PulseAge),.22f,2.7f,Glint,.04f,Fade);
    }
}

void FScene::Fight(FView& V,FSound& Sound)
{
    const float Now=V.Time;
    const bool Crowd=Heroes.Num()>10;
    const bool Jump=Previous<0 || Now<Previous || Now-Previous>.32f;
    int Sounds=0;
    Shake=0;
    auto Cross=[&](float T){return !Jump && Previous<T && Now>=T && !V.Paused;};
    auto Play=[&](float BoardX,const FString& Key,float Gain,float Pitch=1.f)
    {
        if(Sounds>=3)return;
        Sound.Play(Key,Gain*(Crowd?.82f:1.f),Pitch,BoardX);
        ++Sounds;
    };
    auto Glow=[&](FVector P,float Size,uint32 Tint,float Light)
    {
        Air.Disc(P,Size*1.31f,Tint,Light*.132f,true,1,20);
        Air.Disc(P,Size*.59f,Tint,Light*.315f,true,.90f,18);
        Air.Disc(P,Size*.165f,0xfff7de,Light*.52f,true,.87f,14);
    };
    const FVector Near=FVector(-CP,0,SP);
    for(int32 I=0;I<Events.Num();++I)
    {
        const auto& E=Events[I];
        const float Age=Now-E.Time;
        if(Age<0)break;
        if(Age>1.9f || E.Type==TEXT("state"))continue;
        const auto* H=Find(E.Subject);
        if(!H)continue;
        if(E.Leap){JumpTrail(E,Age,V.Quality);continue;}
        const float S=H->Size;
        const bool Cast=E.Type==TEXT("cast");
        const auto Foot=H->Ground()+FVector(0,0,2.5);
        const auto Chest=H->Point(.86f);
        if(Cast || E.Type==TEXT("attack"))
        {
            if((E.Cut>=0 && Now>=E.Cut) || (E.Release>FinalBlow+.0001f && Now>=FinalBlow))continue;
            const uint32 C=Cast?HeroInk(*H):H->Side?0xffb77f:0xb5f4ff;
            const bool Ward=E.Fx==TEXT("ward"),Heal=E.Fx==TEXT("heal");
            const auto* Target=Find(E.Target);
            if(!Target)continue;
            if(Cast)Signature(Ground,Air,*H,*Target,E,Now,V.Quality,Crowd);
            const auto To=Target->Point(.84f)+Near*15;
            const auto From=H->Edges.Num()?H->Edges[0].Tip:Chest;
            const float Until=E.Release-Now;
            const float Since=Now-E.Impact;
            if(Cast && Until>0)
            {
                const float Charge=1-Clamp01(Until/FMath::Max(.03f,E.Release-E.Time));
                const float Strength=Smooth(Charge)*.91f;
                Ground.Disc(Foot,S*1.06f,C,Strength*.42f);
                Ground.Ring(Foot,S*(1.f-.42f*Charge),2.6f,C,Strength);
                for(int J=0;J<3;++J)
                {
                    const float Spin=2.0944f*J+Charge*2.2f;
                    Ground.Ring(Foot,S*(.52f+Charge*.24f),2.3f,C,Strength,Spin,1.2f,10);
                    const FVector M=Foot+Radial(Spin,S*.58f);
                    Air.Beam(M,M+FVector(0,0,S*(.5f+Charge)),4,.1f,C,Strength,0);
                }
                Glow(From,S*(.09f+.18f*Charge),C,Strength);
                Flash(From+Near*20,C,3.25f*Strength,170.f);
            }
            if(Cross(E.Release))
            {
                const TCHAR* Key=Cast?
                    (Ward?TEXT("guard"):Heal?TEXT("heal"):H->Id==TEXT("ember")?TEXT("cannon"):
                    H->Id==TEXT("frost")?TEXT("thunder"):E.Fx==TEXT("volley")?TEXT("volley"):
                    E.Fx==TEXT("strike")||E.Fx==TEXT("cleave")?TEXT("strike"):TEXT("cast")):
                    E.Fx==TEXT("bolt")?TEXT("bolt"):E.Fx==TEXT("arrow")?TEXT("arrow"):TEXT("blade");
                Play(H->X,Key,Cast?.43f:.25f,.965f+.023f*(I%5));
            }
            // Keep an arrow's origin anchored to the actual socket at release,
            // so the release hand can recover without pulling the tail sideways.
            if(E.Impact>E.Release+.002f && Until<=0 && Since<.036f)
            {
                const float P=Clamp01(-Until/(E.Impact-E.Release));
                FPose ReleasePose;
                auto& Shooter=Heroes[E.Subject];
                auto Root=Frame(Shooter,E.Subject,E.Release,ReleasePose,false);
                TArray<FEdge> Launch;
                Shooter.Rig->SampleEdges(ReleasePose,Root,Launch);
                const FVector Start=Launch.Num()?Launch[0].Tip:From;
                const int32 Count=E.Fx==TEXT("volley")?FMath::Clamp(E.Targets.Num(),1,5):1;
                const auto Missile=Cast?Projectiles::Style(H->Id):Projectiles::EStyle::Plain;
                if(Missile!=Projectiles::EStyle::Plain)
                {
                    // Sample the receiving chest once at the cue's hit time. Moving
                    // targets cannot swap lanes or drag an already emitted wake.
                    FVector Marks[5];
                    int32 Hits=0;
                    for(int32 J=0;J<Count;++J)
                    {
                        const int32 Idx=Count>1?E.Targets[J]:E.Target;
                        if(!Find(Idx))continue;
                        FPose AtHit;
                        const auto Body=Frame(Heroes[Idx],Idx,E.Impact,AtHit,false);
                        Marks[Hits++]=Body.TransformPosition(FVector(0,0,.8))+Near*14;
                    }
                    for(int32 J=0;J<Hits;++J)
                    {
                        // Rank by screen X, preserving event order for ties.
                        float Lane=0;
                        for(int32 K=0;K<Hits;++K)
                        {
                            if(J==K)continue;
                            const bool Right=Marks[J].Y==Marks[K].Y?J>K:Marks[J].Y>Marks[K].Y;
                            Lane+=Right?.5f:-.5f;
                        }
                        Projectiles::Draw(Ground,Air,Missile,Start,Marks[J],P,Since,Lane,V.Quality,Crowd);
                    }
                }
                else for(int32 J=0;J<Count;++J)
                {
                    const auto* Mark=Count>1?Find(E.Targets[J]):Target;
                    if(!Mark)continue;
                    const FVector End=Mark->Point(.81f)+Near*14;
                    const float Bend=Cast?(E.Fx==TEXT("ray")?4.f:58.f):17.f;
                    auto At=[&](float T)
                    {
                        return FMath::Lerp(Start,End,double(T))+
                            FVector(0,(J%2?1:-1)*J*6,Bend)*(4*T*(1-T));
                    };
                    const auto Head=At(P);
                    const bool Ray=E.Fx==TEXT("ray");
                    const float Thick=Cast?5.5f:2.8f;
                    FVector Front=Head;
                    for(int32 K=1;K<=5;++K)
                    {
                        const float K0=1.f-(K-1)*.2f,K1=1.f-K*.2f;
                        const auto Back=At(FMath::Max(0.f,P-K*(Ray?.2f:.067f)));
                        Air.Beam(Front,Back,Thick*3*K0,Thick*3*K1,C,.4f*K0,.35f*K1);
                        Air.Beam(Front,Back,Thick*K0,Thick*K1,C,K0,K1);
                        Air.Beam(Front,Back,Thick*.44f*K0,Thick*.4f*K1,0xfffbe3,K0,K1);
                        Front=Back;
                    }
                    Glow(Head,Cast?16:8,C,1);
                    if(E.Fx==TEXT("arrow")||E.Fx==TEXT("volley"))
                    {
                        const auto D=(Head-At(FMath::Max(0.f,P-.09f))).GetSafeNormal();
                        Air.Beam(Head-D*16,Head+D*6,7,.1f,0xfff9d2,1,1);
                    }
                }
            }
            if(Cast && Since>=0 && Since<.55f)
            {
                const float T=Since/.55f,Fade=1-Smooth(T);
                Flash((Ward||Heal?Chest:To)+Near*52,C,5.25f*Fade,254.f);
                const bool Nova=E.Fx==TEXT("nova"),Cloud=E.Fx==TEXT("burst");
                const auto GroundHit=(Ward||Heal||Nova?Foot:Target->Ground()+FVector(0,0,2.4));
                if(Nova||Cloud||Ward||Heal||E.Fx==TEXT("cleave")||E.Fx==TEXT("strike"))
                {
                    const float R=S*(.37f+(Nova?1.68f:Cloud?1.19f:.87f)*(1-FMath::Pow(1-T,3)));
                    const bool Frost=H->Id==TEXT("frost")||H->Id==TEXT("wolf");
                    const bool Broad=Nova||Cloud||Heal||Ward;
                    const float Field=Fade*(Frost?.42f:.84f);
                    Ground.Disc(GroundHit,R*1.14f,C,Field*(Broad?.58f:.37f));
                    if(Broad)
                    {
                        Ground.Ring(GroundHit,R,10*Fade+1,C,Field*.55f);
                        Ground.Ring(GroundHit,R*.982f,2.4f,0xfffde0,Field);
                    }
                    else
                    {
                        // The weapon's direction opens the wash. Leave a gap
                        // between the two glints so team colours stay legible.
                        const float Spin=H->Yaw+1.31f*(1-Fade);
                        for(int32 J=0;J<2;++J)
                        {
                            const float Start=Spin+UE_PI*J;
                            Ground.Ring(GroundHit,R,6*Fade+1,C,Field*.22f,Start,2.04f,12);
                            Ground.Ring(GroundHit,R*.971f,1.6f,C,Field*.64f,Start+.37f,1.36f,9);
                        }
                    }
                    const int32 N=Frost?(3+V.Quality):(V.Quality==0?5:V.Quality==1?7:10);
                    for(int32 K=0;Broad && K<N;++K)
                    {
                        const float A=I*1.37f+K*UE_TWO_PI/N+T*(Nova?.99f:.23f);
                        const FVector P=GroundHit+Radial(A,R*.92f);
                        const float L=(.53f+.44f*FMath::Cos(17.f*K))*S;
                        if(Nova || Cloud)
                        {
                            const auto Peak=P+Radial(A,L*.56f)+FVector(0,0,L*Fade+3);
                            Air.Beam(P,Peak,4.8f,0,C,.57f*Fade,.18f*Fade);
                            if(!Frost)Air.Beam(P,Peak,1.4f,0,0xffffdf,.47f*Fade,0);
                        }
                        else Ground.Ring(GroundHit,R+6+K%3*3,2,C,Fade,A,2.1f/N,4);
                    }

                }
                if(E.Fx==TEXT("chain")||E.Fx==TEXT("ray")||Heal||Ward)
                {
                    FVector A=Chest;
                    for(const int32 Idx:E.Targets)
                    {
                        const auto* Mark=Find(Idx);
                        if(!Mark || Idx==E.Subject)continue;
                        const auto B=Mark->Point(.78f);
                        const auto Mid=(A+B)*.5+FVector(0,0,35);
                        Air.Beam(A,Mid,3.5f,5,C,Fade*.75f,Fade*.88f);
                        Air.Beam(Mid,B,5,3.5f,C,Fade*.88f,Fade*.47f);
                        if(E.Fx==TEXT("chain"))A=B;
                    }
                }
            }
            continue;
        }

        if(E.Type==TEXT("damage") && Age<.45f)
        {
            const bool Big=E.Crit||E.Kind==TEXT("skill");
            const bool Guarded=E.Amount>0 && E.Blocked>=E.Amount;
            const float T=Clamp01(Age/(Big?.38f:.265f));
            if(T>=1)continue;
            const float F=(1-T)*(1-T);
            // Set the blow on the near side of the target. The face and hands
            // remain readable even when two skills land on the same frame.
            const auto* Source=Find(E.Source);
            const FVector Dir=Source?(Source->Ground()-H->Ground()).GetSafeNormal():FVector(0,H->Side?-1:1,0);
            const auto Hit=Chest+Near*S*.49+Dir*S*(Guarded?.37:.23);
            const uint32 C=Guarded?0x78dfff:Big&&Source?HeroInk(*Source):Big?0xffb34e:0xffdb9c;
            if(Cross(E.Time))Play(H->X,Guarded?TEXT("shield"):E.Crit?TEXT("crit"):TEXT("hit"),Big?.38f:.24f,.96f+(I%5)*.022f);
            if(Big&&!Guarded)Shake=FMath::Max(Shake,2.1f*F);
            const float R=S*(Big?.44f:.283f)*(Crowd?.89f:1.f);
            const float HitPulse=F*(Big?1.f:.85f);
            Glow(Hit,R*(.4f+.6f*F),C,HitPulse);
            if(Big)Flash(Hit+Near*35,C,2.6f*F,153.f);
            if(Guarded)
            {
                const FVector Side(-Dir.Y,Dir.X,0);
                const float Radius=S*(.37f+.138f*Smooth(T));
                FVector Last;
                for(int32 K=0;K<=10;++K)
                {
                    const float A=K*.235f-1.175f;
                    const auto Next=Chest+Near*S*.39+(Dir*FMath::Cos(A)+Side*FMath::Sin(A))*Radius+FVector(0,0,A*S*.19);
                    if(K)
                    {
                        const float Fade=HitPulse*FMath::Sin((K-.5f)*UE_PI/10.f);
                        Air.Beam(Last,Next,5,5,C,.32f*Fade,.32f*Fade);
                        Air.Beam(Last,Next,1.7f,1.7f,0xc1efff,Fade,Fade);
                    }
                    Last=Next;
                }
            }
            const float Angle=I*2.38f;
            for(int K=0;K<2;++K)
            {
                auto Slash=ArcOffset(Angle+1.57f*K,R*(.72f+T));
                const float Glint=HitPulse*(K?.37f:.69f);
                Air.Beam(Hit-Slash,Hit,.1f,2.45f,0xfff2c2,0,Glint);
                Air.Beam(Hit,Hit+Slash,2.45f,.1f,0xfff2c2,Glint,0);
            }
            const int N=3+(Big?2:0)+V.Quality*(Big?4:2);
            for(int K=0;K<N;++K)
            {
                const float A=Angle+K*2.4f;
                const auto D=ArcOffset(A,R*(.94f+.39f*(K%5)));
                const auto P=Hit+D*(.21+T*1.34)+FVector(0,0,S*T*(.52f-T));
                Air.Beam(P-D*.28f,P,2.6f*F,.4f,C,F,.8f*F);
            }
        }
        else if((E.Type==TEXT("shield") || E.Type==TEXT("heal")) && Age<.55f)
        {
            const bool Heal=E.Type==TEXT("heal");
            const float T=Age/.55f,F=1-Smooth(T);
            const uint32 C=Heal?0x80ffc3:0x82deff;
            if(Cross(E.Time) && E.Kind==TEXT("skill"))Play(H->X,Heal?TEXT("heal"):TEXT("shield"),.25f);
            if(Heal)
            {
                HealLeaves(Ground,Air,Foot,S,T,I,(Crowd || !V.Quality)?2:3);
                continue;
            }
            for(int K=0;K<5;++K)
            {
                const auto P=Foot+Radial(K*1.2566f+T,S*.48f)+FVector(0,0,S*(.12f+1.3f*T));
                Air.Beam(P,P+FVector(0,0,.61f*S),5,.4f,C,F,0);
            }
            Ground.Ring(Foot+FVector(0,0,T*S),S*.55f,2.55f,C,F);
        }
        else if(E.Type==TEXT("death") && Age<.78f)
        {
            if(Cross(E.Time))Play(H->X,TEXT("death"),.36f);
            const float T=Age/.78f,Fade=1-Smooth(T);
            Shake=FMath::Max(Shake,3.1f*FMath::Pow(1-T,6));
            Ground.Ring(Foot,S*(.3f+.73f*T),2.2f,0xffd786,Fade);
            for(int K=0;K<6+V.Quality*4;++K)
            {
                const auto P=Foot+Radial(K*2.4f+T,S*T*.7f)+FVector(0,0,S*(.44f+T*(1.5f+.5f*FMath::Cos(K*9.f))));
                Air.Beam(P,P+FVector(0,0,17),3.5f,.2f,0xffda97,Fade,.12f*Fade);
            }
        }
        else if(E.Type==TEXT("stun")&&Age<E.Duration)
        {
            for(int K=0;K<3;++K)
            {
                const auto P=H->Point(1.73f)+Radial(7*Age+K*2.0944f,18);
                Air.Disc(P,6,0xffe28b,1,true,1,6);
            }
        }
    }
}
}
