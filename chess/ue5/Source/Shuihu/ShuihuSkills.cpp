#include "ShuihuSkills.h"
#include "ShuihuScene.h"

namespace Shuihu
{
namespace SkillArt
{
// All motion is a function of the tape clock. No per-frame spawning, retained
// emitter state or random numbers, including during paused seeks and rewinds.
struct FInk
{
    FBrush& Ground;
    FBrush& Air;
    const FBody& H;
    const FBody& Target;
    const FEdge* Socket;
    float T;      // impact-relative seconds, negative during wind-up and flight
    float Fire;   // release-relative seconds
    float Travel;
    float Load;   // eased draw from E.Time to E.Release
    float Gain;
    int32 Detail;
    int32 Marks;
    bool Study;
};

static FVector Up(float Z) { return FVector(0,0,Z); }
static FVector Facing(const FBody& H) { return FVector(-FMath::Cos(H.Yaw),FMath::Sin(H.Yaw),0); }
static FVector Across(const FVector& D) { return FVector(-D.Y,D.X,0); }
static FVector Dial(float A) { return FVector(FMath::Sin(A),FMath::Cos(A),0); }
static float Fall(float T,float End) { return 1.f-Smooth(T/End); }
static FVector Front(const FBody& H,float Height)
{
    return H.Point(Height)+FVector(-CP,0,SP)*H.Size*.41f;
}

// Four corners with a hot shoulder and transparent points, two triangles.
static void Fleck(FBrush& B,const FVector& P,const FVector& Half,const FVector& Width,
                  uint32 Color,float Alpha)
{
    if(Alpha<.004f)return;
    B.Triangle(P-Half,P-Width,P+Width,Color,0,Alpha,Alpha);
    B.Triangle(P+Half,P+Width,P-Width,Color,0,Alpha,Alpha);
}

// An ink wash along a sloped circular path. Vertex alpha only peaks at the
// outside edge. The edge and body share stations to avoid seams at low LOD.
static void Crescent(FBrush& B,const FVector& P,const FVector& X,const FVector& Y,
                     float Start,float Sweep,float Width,uint32 Color,float Alpha,int32 Steps,bool Rim)
{
    if(Alpha<.004f)return;
    FVector Outer=P+X*FMath::Cos(Start)+Y*FMath::Sin(Start),Inner=Outer;
    float Last=0;
    for(int32 I=1;I<=Steps;++I)
    {
        const float U=float(I)/Steps,A=Start+Sweep*U;
        const float Shape=4*U*(1-U),Light=Alpha*Shape;
        const FVector Rad=X*FMath::Cos(A)+Y*FMath::Sin(A);
        const FVector Next=P+Rad,Inside=Next-Rad*(Width*Shape);
        if(I>1)B.Triangle(Outer,Inner,Next,Color,Last,0,Light);
        if(I<Steps)B.Triangle(Next,Inner,Inside,Color,Light,0,0);
        if(Rim)
        {
            // A soft threshold keeps only the moving highlight, never a full
            // white outline after the body of the stroke has disappeared.
            const auto Gleam=[](float L){return .83f*L*Smooth((L-.059f)/.18f);};
            B.Beam(Outer,Next,1.9f,1.9f,0xe5fbff,Gleam(Last),Gleam(Light));
        }
        Outer=Next;
        Inner=Inside;
        Last=Light;
    }
}

// Register the small charge along the real socket. The larger impression
// in space can outlive it, but nothing remains stuck to a recovering hand.
static void Channel(const FInk& V,uint32 Hue,bool Draw)
{
    const float End=Draw?.039f:.079f;
    if(!V.Socket || V.Fire>=End)return;
    const float Q=Smooth((V.Fire+.22f)/.235f);
    const float A=V.Gain*V.Load*Smooth((V.Fire+.24f)/.14f)*Fall(V.Fire,End);
    if(A<.005f)return;
    const FVector Axis=V.Socket->Tip-V.Socket->Guard;
    const FVector Side=FVector::CrossProduct(Axis,FVector(-CP,0,SP)).GetSafeNormal();
    const FVector Point=V.Socket->Guard+Axis*(.21f+.79f*Q)+FVector(-CP,0,SP)*2;
    float Width=V.H.Size*(Draw?.11f:.063f);
    if(V.Study)
    {
        // Socket positions are measured for the whole pose, but the glint
        // extends beyond the steel. Narrow it near the study window edges.
        const float X=float(800+Point.Y),Y=float(371-SP*Point.X-CP*Point.Z);
        const float Margin=FMath::Min(FMath::Min(X-170,1010-X),FMath::Min(Y-136,706-Y));
        Width=FMath::Min(Width,FMath::Max(0.f,Margin*.55f));
    }
    const FVector Tail=Point-Axis*(Draw?.39f:.21f);
    V.Air.Beam(Tail,Point,.3f,3.2f,Hue,0,A*.39f);
    if(Draw)
    {
        const FVector Shoulder=Side*(Width*(1.47f-Q));
        V.Air.Triangle(Tail-Shoulder,Tail+Shoulder,Point,Hue,0,0,A*.31f);
    }
    else
    {
        const FVector Glint=Axis.GetSafeNormal()*Width;
        Fleck(V.Air,Point,Glint*1.55f,Side*(Width*.27f),Hue,A*.51f);
    }
    if(V.Study || V.Detail>0)
        Fleck(V.Air,Point,Side*Width*1.31f,Axis.GetSafeNormal()*(Width*.17f),0xffedc6,A*.44f*Q);
}

// The six fractures grow from the ground, in sweep order. A shard lifts
// off each break and falls back onto the same line, independent of FPS.
static void FrostBreak(const FInk& V)
{
    const float T=V.T,S=V.H.Size;
    if(T<-.067f || T>=.447f)return;
    const FVector P=V.H.Ground()+Up(4);
    // The floor mark stays on the feet even when the study camera moves
    // the boots down to frame an upright spear.
    const float Depth=V.Study?FMath::Clamp((704.f-V.H.Y)/S,0.f,.68f):1.f;
    const int32 Step=V.Detail==0?2:1;
    for(int32 I=0;I<6;I+=Step)
    {
        const float Delay=T-.012f*I;
        const float Fill=Smooth((Delay+.067f)/.105f);
        const float A=V.Gain*Fill*Fall(Delay-.092f,.295f);
        if(A<.005f)continue;
        const float Angle=I*1.04719755f+.24f+.077f*FMath::Sin(4.27f*I);
        FVector D=Dial(Angle),Side=Across(D);
        D.X*=Depth;
        Side.X*=Depth;
        const float Length=S*(.88f+.29f*Fill+.144f*(I%3));
        const FVector From=P+D*(.33f*S);
        const FVector Joint=From+D*Length*.27f+Side*S*(I%2?.135f:-.124f);
        const FVector Edge=P+D*Length;
        V.Ground.Triangle(From,Joint,Edge,0x174d84,A*.16f,A*.65f,0);
        V.Air.Beam(From,Joint,1,2.6f,0x42bfff,0,A*.43f);
        V.Air.Beam(Joint,Edge,2.6f,.3f,0x8cffff,A*.53f,A*.04f);
        if(V.Detail>0)
            V.Air.Beam(Joint,Joint+(D+Side*(I%2?1:-1))*S*.23f,1.8f,.22f,0x9ddaff,A*.4f,0);
        if(V.Detail==1 && I%2)continue;
        const float Q=Clamp01((Delay+.023f)/(.28f+.045f*(I%3)));
        const float Lift=4*Q*(1-Q);
        if(Lift<.01f)continue;
        const FVector Base=Edge-D*S*(.19f-.28f*Q)+Up(S*Lift*(.08f+.068f*(I%3)));
        const FVector Tip=Base+Up(S*Lift*(.33f+.082f*(I%2)))+D*S*Lift*.15f;
        const FVector W=ScreenAxis(S*.065f*Lift,0);
        const FVector Ridge=Base+Up(S*.089f*Lift)-D*(S*.048f*Lift);
        V.Ground.Triangle(Base-W,Tip,Base+W,0x1366a2,A*.28f,A*.82f,A*.57f);
        V.Air.Triangle(Base-W,Ridge,Tip,0x4dcfff,0,A*.19f,A*.34f);
        V.Air.Triangle(Base+W,Tip,Ridge,0x98f6ff,A*.09f,A*.62f,A*.27f);
    }
}

// Lin Chong. The spear draws a rising arc through the target line, then the
// wind carries broken flecks of snow back across the hem of his cloak.
static void SnowSweep(const FInk& V)
{
    Channel(V,0x83d9ff,false);
    const float T=V.T,S=V.H.Size,K=V.Gain;
    if(T>=.48f)return;
    FVector F=Facing(V.H),Side=Across(F);
    if(V.Study){F.X*=.72f;Side.X*=.72f;}
    FrostBreak(V);
    const float Margin=V.Study?FMath::Max(0.f,V.H.Y+.72f*S-700.f):0.f;
    const FVector P=V.H.Point(.39f)+Up(Margin/float(CP));
    const float Spin=Smooth((T+.17f)/.42f),Push=Smooth((T+.15f)/.27f);
    const float R=S*(.82f+.63f*Push+.21f*Spin);
    const float A=K*Smooth((T+.19f)/.19f)*Fall(T,.31f);
    const float End=-1.61f+5.33f*Spin,Span=1.1f+2.36f*Push;
    const FVector X=F*R,Y=Side*R+Up(S*.31f);
    const int32 Steps=10+V.Detail*4;
    // Let the pigment lag the steel. Both impressions follow the spear
    // plane, but the shadow fans out and remains after the glint has faded.
    const float Wash=K*Smooth((T+.18f)/.21f)*Fall(T-.031f,.399f);
    const float Lag=.076f+.39f*Spin;
    Crescent(V.Ground,P,X,Y,End-Span-Lag,Span,.338f,0x0c407d,Wash*.84f,Steps,false);
    Crescent(V.Air,P,X,Y,End-Span,Span,.187f,0x2eaaff,A*.43f,Steps,V.Detail>0);
    if(V.Detail==2)
    {
        Crescent(V.Air,P,X*.87f,Y*.87f,End-Span-.13f,Span*.83f,.046f,0x79edff,
                 A*.24f,Steps-3,false);
        if(!V.Study)
        {
            // Two broken dry edges leave an unlit gap at the crossing.
            const FVector Outer=X*(1.024f+.066f*Spin),Raised=Y*1.075f+Up(.07f*S*Spin);
            Crescent(V.Ground,P,Outer,Raised,End-Span-Lag*.39f,Span*.58f,.075f,
                     0x092e55,Wash*.83f,12,false);
            Crescent(V.Air,P,Outer,Raised,End-Span*.32f,Span*.35f,.035f,
                     0x94ecff,A*.56f,9,false);
            Crescent(V.Air,P,X*.94f,Y*.94f,End-Span*.29f-.088f,Span*.31f,.038f,
                     0xffc381,A*.28f,8,false);
        }
    }
    const int32 N=4+V.Detail*3;
    for(int32 I=0;I<N;++I)
    {
        const float Q=Clamp01((T+.29f-.029f*(I%4))/.68f);
        const float Wind=FMath::Sin(I*4.12f+Q*3.9f);
        const float Angle=I*2.4f+Q*1.78f+Wind*.21f;
        const FVector Snow=V.H.Ground()+Dial(Angle)*S*(.43f+.93f*Q)
                          +Up(Margin/float(CP)+S*(.12f+(.67f+.21f*(I%3)+.12f*Wind)*(1-Q)));
        const float B=K*(.33f+.11f*Wind)*Smooth(Q*4)*Fall(Q-.6f,.4f);
        if(I%3==1)
        {
            const float Size=S*(.047f+.018f*(I%2));
            for(int32 J=0;J<3;++J)
            {
                const float SpinAngle=J*1.04719755f+Wind+.83f*Q;
                const FVector D=ScreenAxis(FMath::Cos(SpinAngle)*Size,FMath::Sin(SpinAngle)*Size);
                V.Air.Beam(Snow-D,Snow+D,1.7f,1.7f,0x83e7ff,B*.81f,B*.81f);
            }
            continue;
        }
        if(!V.Study && V.Detail>0 && I%3==0)
        {
            // Loose ice shears away along the tangents of the outer stroke.
            const float Age=Clamp01((T+.12f-.013f*I)/.442f);
            const float Alpha=K*Smooth(Age*4)*Fall(Age-.36f,.64f);
            const float Theta=End-Span*(.07f+.081f*I)+Age*.31f;
            const auto Edge=X*FMath::Cos(Theta)+Y*FMath::Sin(Theta);
            const auto Tangent=Y*FMath::Cos(Theta)-X*FMath::Sin(Theta);
            const float Arc=4*Age*(1.f-Age);
            const auto Tip=P+Edge*(1.023f+Age*(.23f+.12f*Wind))+
                           Up(S*Arc*(.165f+.03f*I));
            const auto Tail=Tip-Tangent*(.084f+Arc*.103f);
            const auto Half=Edge*(.007f+.014f*Arc);
            V.Ground.Triangle(Tail-Half,Tail+Half,Tip,0x114982,0,Alpha*.47f,Alpha*.67f);
            V.Air.Triangle(Tail-Half,Tip,Tail+Half,0x8edefd,0,Alpha*.71f,Alpha*.16f);
            V.Air.Beam(Tip,Tail,2.6f,0,0xd7faff,Alpha*.47f,0);
            continue;
        }
        const float L=S*(.035f+.083f*Push)*(.68f+.17f*(I%4));
        Fleck(V.Air,Snow,ScreenAxis(L,L*(.15f+.51f*Wind)),ScreenAxis(-Wind,1.3+.37*(I%4)),
              0xcdefff,B);
    }
}

// Yan Qing. Paired swallow tails close on the chosen enemy, then split as
// the real bolt arrives. The projectile pass owns the release socket.
static void SwallowShot(const FInk& V)
{
    const float T=V.T,K=V.Gain;
    float S=V.Target.Size;
    const float Progress=Clamp01(V.Fire/FMath::Max(.03f,V.Travel));
    const float Flight=Smooth(Progress);
    const float Open=Smooth(T/.205f),Settle=V.Study?Smooth((V.Fire+.15f)/.14f):1.f;
    const float A=K*V.Load*Fall(T,.34f)*Settle;
    const float Shadow=K*Smooth((T+.047f)/.093f)*Fall(T-.056f,V.Study?.292f:.377f);
    if(A<.005f && Shadow<.005f)return;
    FVector P=Front(V.Target,.75f),Side=ScreenAxis(1,0),Along=ScreenAxis(0,1);
    if(V.Study && V.Socket)
    {
        // Without an enemy, the sight folds out of the bow and rides the
        // bolt. Face the wings along the actual projected firing direction.
        const FVector Root=V.Socket->Tip,Delta=P-Root;
        Along=ScreenAxis(Delta.Y,-SP*Delta.X-CP*Delta.Z).GetSafeNormal();
        Side=FVector::CrossProduct(Along,FVector(-CP,0,SP)).GetSafeNormal();
        // Follow exactly the same centreline as StudyFlight. The wing
        // spacing eases independently, without sliding off the bolt.
        P=Root+Delta*Progress+Up(S*.21f*Progress*(1-Progress))+FVector(-CP,0,SP)*6;
        const float X=float(800+P.Y),Y=float(371-SP*P.X-CP*P.Z);
        const float RoomX=FMath::Min(X-170,1010-X),RoomY=FMath::Min(Y-136,706-Y);
        const float Margin=FMath::Min(RoomX,RoomY);
        S=FMath::Min(S*(.64f+.36f*Flight),FMath::Max(0.f,Margin*.71f));
        // A rear-facing bolt may have very little vertical travel, but
        // plenty of width. Fit each projected wing across that free space
        // without stretching the flight path or moving the release socket.
        if(S>.01f)
        {
            const float SideX=FMath::Abs(float(Side.Y)),SideY=FMath::Abs(float(SP*Side.X+CP*Side.Z));
            const float ClearX=(RoomX-.48f*S-3.f)/FMath::Max(.01f,SideX);
            const float ClearY=(RoomY-.48f*S-3.f)/FMath::Max(.01f,SideY);
            const float Width=FMath::Min(V.Target.Size*(.74f+.26f*Flight),FMath::Min(ClearX,ClearY)*.74f);
            Side=Side*FMath::Clamp(Width/S,1.f,2.72f);
        }
        const float Tension=Smooth((V.Fire+.17f)/.16f)*Fall(V.Fire,.043f);
        const FVector Cord=V.Socket->Guard+(Root-V.Socket->Guard)*(.47f+.22f*Tension);
        for(int32 Sign=-1;Sign<=1;Sign+=2)
        {
            const FVector Wing=Cord+Side*(Sign*S*.62f)+Along*S*.17f;
            V.Air.Beam(Cord,Wing,2.3f,.4f,0xffeac2,A*Tension*.66f,0);
            V.Air.Beam(Cord,Wing,6.f,1.f,0xad7cff,A*Tension*.18f,0);
        }
    }
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const float D=S*Sign;
        const FVector Nose=P+Side*D*(.72f-.25f*V.Load-.27f*Flight+.51f*Open)+Along*S*.13f*Open;
        const FVector Elbow=Nose+Side*D*.16f-Along*S*(.09f+.12f*Open);
        const FVector Wing=Nose+Side*D*(.29f+.19f*Open)-Along*S*(.36f-.18f*Open);
        const FVector Tail=Nose+Side*D*(.14f+.11f*Open)+Along*S*.16f;
        V.Air.Triangle(Nose,Elbow,Wing,0xb099ff,A*.39f,A*.23f,0);
        V.Air.Beam(Nose,Wing,2.8f,.4f,0xf0d9ff,A*.57f,A*.06f);
        V.Air.Beam(Nose,Tail,3,.1f,0xc2acff,A*.46f,0);
        if(V.Detail>0)
            V.Air.Beam(Elbow,Elbow+Side*D*.24f-Along*S*.09f,2.7f,0,0xaf8aff,A*.42f,0);
    }
    // A violet crescent opens into the contact from underneath. It grows
    // outwards after the shaft vanishes, leaving the victim's face clear.
    const float Moon=K*Smooth((T+.047f)/.093f)*Fall(T-.056f,.292f);
    if(Moon<.004f && Shadow<.004f)return;
    const float Arc=Smooth((T+.051f)/.31f);
    const float R=S*(.37f+.63f*Arc);
    const FVector X=Side*R,Y=Along*(R*.72f);
    const float Start=V.Study?-3.21f+.24f*Arc:-.38f+.51f*Arc;
    const float Span=2.84f+.39f*Arc;
    const int32 Steps=7+V.Detail*4;
    Crescent(V.Ground,P,X,Y,Start,Span,.39f,0x371c61,Shadow*.94f,Steps,false);
    Crescent(V.Air,P,X,Y,Start,Span,.29f,0x983fff,Moon*.34f,Steps,false);
    Crescent(V.Air,P,X,Y,Start,Span,.061f,0xffbcdf,Moon*.42f,Steps,false);
    if(V.Detail>0)
    {
        const FVector Petal=P+X*FMath::Cos(Start)+Y*FMath::Sin(Start);
        Fleck(V.Air,Petal,Side*R*.18f,Along*R*.038f,0xffbf7d,Moon*.59f);
        Fleck(V.Air,Petal,Along*R*.11f,Side*R*.026f,0xffecb2,Moon*.48f);
    }
}

// Gongsun Sheng. Unequal lengths keep the main stroke asymmetric. A brief
// cold core arrives before the violet discharge spreads across the seal.
static void Lightning(const FInk& V,const FVector& P)
{
    const float T=V.T,S=V.Target.Size;
    if(T<=-.076f || T>=.247f)return;
    // A fine leader travels down from the sky. The return stroke and
    // its forks are locked to the actual hit, even at half speed.
    const float Leader=Smooth((T+.076f)/.076f);
    const float Stroke=Smooth(T/.019f)*Fall(T,.247f);
    const float Flash=V.Gain*(.34f*Leader*(1-Stroke)*Fall(T,.062f)+Stroke);
    if(Flash<.014f)return;
    const float Core=V.Gain*Stroke*Fall(T-.024f,.116f);
    // The upper end feathers out inside the court instead of ending with a
    // solid cap. Offsets are stable at a paused or fractionally sampled time.
    constexpr float Height[]={0,.142f,.191f,.347f,.384f,.453f,.642f,.669f,.795f,.938f,1.f};
    constexpr float Bend[]={0,-.103f,-.047f,-.155f,-.08f,-.114f,.13f,.076f,.149f,.082f,.134f};
    const float Reach=V.Study?S*1.93f:FMath::Min(315.f,S*3.75f);
    const float W=V.Study?1.42f:1.f;
    // Slide the run past the left shoulder, leaving the area around the
    // eye line unlit. Pull in depth only, preserving the exact ground hit.
    const FVector Base=P+FVector(-CP,0,SP)*S*.55f;
    FVector Last=Base;
    for(int32 I=1;I<=10;++I)
    {
        const float U=Height[I],Prev=Height[I-1];
        const float Shift=.057f*FMath::Sin(T*45.f+I*2.34f)+.034f*FMath::Cos(T*91.f-I*.83f);
        const float Shoulder=.37f*Smooth(U/.33f)*Fall(U-.47f,.49f);
        const FVector Next=Base+FVector(S*.055f*FMath::Sin(I*4.14f+T*25.f),S*(Bend[I]+Shift-Shoulder),Reach*U);
        const auto Pulse=[&](float H){return Fall(H-.62f,.38f)*Smooth((H+Leader*1.22f-1.f)/.22f);};
        const float A=Pulse(Prev),B=Pulse(U);
        V.Ground.Beam(Last,Next,W*(6.3f-Prev*4),W*(6.3f-U*4),0x361365,Flash*A*.69f,Flash*B*.69f);
        V.Air.Beam(Last,Next,W*(13.f-Prev*8),W*(13.f-U*8),0x812dff,Flash*A*.19f,Flash*B*.19f);
        V.Air.Beam(Last,Next,W*(3.45f-Prev*1.7f),W*(3.45f-U*1.7f),
                   0xb4ceff,(.13f*Flash+.32f*Core)*A,(.13f*Flash+.32f*Core)*B);
        if((I==3 || I==6) && V.Detail>0)
        {
            const float Sign=I==3?-1.f:1.f;
            const FVector Elbow=Next+FVector(0,S*Sign*(.17f+Shift),-Reach*.064f);
            const FVector Tip=Elbow+FVector(0,S*Sign*.051f,-Reach*.137f);
            V.Air.Beam(Next,Elbow,W*1.72f,W*1.35f,0xa281ff,Core*.46f,Core*.38f);
            V.Air.Beam(Elbow,Tip,W*1.35f,.12f,0xc0cfff,Core*.38f,0);
        }
        Last=Next;
    }
}

// Four short forks arrive after the axial strike. The seal lasts longer
// than the electricity and settles back to the colour of the board.
static void FiveThunder(const FInk& V)
{
    Channel(V,0xbb8bff,false);
    const float T=V.T,S=V.Target.Size,K=V.Gain;
    const float Pull=V.Load,Open=Smooth(T/.24f);
    const FVector P=V.Target.Ground()+Up(3);
    const float R=S*(1.49f-.52f*Pull+.19f*Open);
    const float A=K*Pull*Fall(T,.43f);
    if(A<.005f)return;
    const float Turn=.29f+.46f*Pull+.12f*Open;
    Lightning(V,P);
    for(int32 I=0;I<4;++I)
    {
        const float Angle=Turn+I*1.5707963f;
        const FVector D=Dial(Angle),Side=Across(D),Foot=P+D*R;
        const FVector Mark=Dial(Angle+.7853982f),Tangent=Across(Mark);
        const FVector Centre=P+Mark*R*.92f;
        const FVector Wing=Tangent*R*.235f;
        V.Ground.Beam(Foot,P+Dial(Angle+1.5707963f)*R,2,2,0x9d80ff,A*.78f,A*.44f);
        Fleck(V.Ground,Foot,D*S*.27f,Side*S*.074f,0xffdd84,A);
        // Broken and unbroken bars rotate into four gates. The lightning
        // dies first, leaving a warm impression of the seal on the stone.
        const float Bar=V.Study?4.1f:2.7f;
        V.Ground.Beam(Centre-Wing,Centre+Wing,Bar,Bar,0xffcd73,A*.9f,A*.9f);
        if(V.Detail>0)
        {
            const FVector Outer=Centre+Mark*R*.113f;
            for(int32 Sign=-1;Sign<=1;Sign+=2)
                V.Ground.Beam(Outer+Wing*Sign*.23f,Outer+Wing*Sign,Bar,Bar,0xf1bd70,A*.8f,A*.8f);
        }
        const FVector X(R,0,0),Y(0,R,0);
        Crescent(V.Air,P,X,Y,1.5707963f-Angle-.59f,1.18f,.115f,0x9863ff,A*.33f,4+V.Detail,false);
        const float Strike=Smooth((T-.009f*I)/.042f)*Fall(T-.008f*I,.247f);
        if(Strike<.005f)continue;
        const float W=FMath::Sin(T*66.f+I*4.f);
        const FVector Fork=P+Up(S*(1.29f+.25f*(I%2)));
        const FVector Joint=P+D*R*.62f+Side*S*(.14f+.09f*W)+Up(S*(.88f+.047f*I));
        const FVector Hook=P+D*R*.43f-Side*S*.09f*W+Up(S*.61f);
        const float B=K*Strike;
        V.Air.Beam(Fork,Joint,.7f,2.4f,0xb59aff,B*.07f,B*.42f);
        V.Air.Beam(Joint,Hook,2.4f,1.8f,0xbfa4ff,B*.42f,B*.36f);
        V.Air.Beam(Hook,Foot,1.8f,.6f,0x96ceff,B*.36f,B*.17f);
        if(V.Detail>0)V.Air.Beam(Joint,Foot+Side*S*.37f,1.5f,0,0x977eff,B*.31f*Fall(T,.18f),0);
    }
}

// Lu Zhishen. The staff plants at the hero's feet, opening a low gilt lotus.
static void LotusWard(const FInk& V)
{
    const float T=V.T,S=V.H.Size;
    const float A=V.Gain*V.Load*Fall(T,.51f);
    if(A<.005f)return;
    const FVector P=V.H.Ground()+Up(4);
    // A staff strike opens an outer whorl along the floor. The inside
    // petals stay cupped at the ankles, clear of the monk's face and hands.
    for(int32 I=0;I<6;++I)
    {
        const float Beat=T-.019f*(I%3),Open=Smooth((Beat+.07f)/.24f);
        const float Angle=I*1.04719755f+.22f*V.Load+.14f*Open;
        const FVector D=Dial(Angle),Side=Across(D);
        const FVector Root=P+D*(S*.21f);
        const FVector Mid=P+D*S*(.43f+.26f*Open)+Up(S*.12f);
        const FVector Bud=P+D*S*(.52f+.63f*Open)+Up(S*(.16f+.29f*(1-Open)));
        const FVector W=Side*S*(.073f+.16f*Open);
        V.Ground.Triangle(Root,Mid-W,Mid+W,0xcc4d23,0,A*.69f,A*.43f);
        V.Ground.Triangle(Bud,Mid+W,Mid-W,0xffa538,A*.9f,A*.43f,A*.69f);
        V.Air.Beam(Mid-W,Bud,.7f,2.5f,0xffbf54,0,A*.39f);
        V.Air.Beam(Bud,Mid+W,2.5f,.7f,0xffedb7,A*.39f,0);
        if(V.Detail==0)continue;
        V.Air.Beam(Root,Bud,.3f,1.8f,0xffd075,0,A*.32f);
        const FVector Inside=Dial(Angle+.523599f);
        const FVector Heart=P+Inside*S*(.38f+.12f*Open)+Up(.14f*S);
        const FVector Crown=P+Inside*S*(.46f+.27f*Open)+Up(S*(.22f+.24f*Open));
        Fleck(V.Air,Heart,Crown-Heart,Across(Inside)*(.092f*S),0xff9c29,A*.25f);
        if(V.Detail==2)
        {
            const float Lift=Smooth((Beat+.04f)/.38f);
            const FVector Seed=Bud+Up(S*.42f*Lift)+Side*(.11f*S*Lift);
            Fleck(V.Air,Seed,Up(S*.091f),Side*(.031f*S),0xffe598,A*.48f*Open);
        }
    }
}

// Ruan Xiaoqi. A fork parts two rolling breakers, mirrored across the body.
static void Breakwater(const FInk& V)
{
    const float S=V.H.Size,T=V.T,Open=Smooth((T+.07f)/.32f);
    const float A=V.Gain*Smooth((T+.13f)/.2f)*Fall(T,.49f);
    if(A<.005f)return;
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const FVector P=V.H.Ground()+Up(S*(.05f+.35f*Open))+
                        FVector(0,S*Sign*(.41f+.29f*Open),0);
        const FVector X(0,S*.37f*Sign,0),Y=Up(S*(.18f+.35f*Open));
        Crescent(V.Air,P,X,Y,-1.32f+.42f*Open,2.32f+1.09f*Open,.51f,0x39caba,A*.38f,
                 7+V.Detail,V.Detail==2);
        const FVector Crest=P+Y*.72f-X*.53f;
        for(int32 J=0;J<=V.Detail;++J)
        {
            const float Q=Clamp01((T-.039f*J)/.37f);
            Fleck(V.Air,Crest-X*Q*(.54f+.34f*J)+Y*Q*(1-Q)*1.76f,
                  ScreenAxis(Sign*4,-5),ScreenAxis(2,Sign*1.6),
                  0xafffee,A*Smooth(Q*4)*.52f);
        }
    }
}

// Sun Erniang. The jar pours a fan of amber drops that cool to jade at the rim.
static void WineSplash(const FInk& V)
{
    const float S=V.Target.Size,A=V.Gain*V.Load*Fall(V.T,.52f);
    if(A<.005f)return;
    const FVector P=V.Target.Ground()+Up(4);
    const int32 N=5+2*V.Detail;
    for(int32 I=0;I<N;++I)
    {
        const float Q=Clamp01((V.T+.11f-.036f*(I%3))/.49f);
        const float B=A*Smooth(Q*4)*Fall(Q-.64f,.36f);
        if(B<.005f)continue;
        const FVector D=Dial(I*2.4f+.25f);
        const float Lift=S*(1.86f+.65f*(I%3));
        auto Drop=[&](float U){return P+D*(S*(.26f+.81f*U))+Up(Lift*U*(1-U));};
        const FVector Head=Drop(Q),Tail=Drop(FMath::Max(0.f,Q-.22f));
        V.Air.Beam(Tail,Head,1,5,0xff8b48,0,B*.31f);
        // Shorten the last falling glint at contact. A fixed extension
        // continues through the floor and into the study scrubber.
        const float Height=Lift*Q*(1-Q);
        const float Span=Height/FMath::Max(.01f,FMath::Abs(float(Head.Z-Tail.Z)));
        Fleck(V.Air,Head,(Head-Tail)*FMath::Min(.32f,Span),Across(D)*3.8f,0xffda77,B*.62f);
        if(V.Detail>0)Fleck(V.Ground,P+D*S*.78f,D*(S*.24f),Across(D)*(S*.052f),
                             0x73ffc2,B*Smooth(Q*2));
    }
}

// Song Jiang. Short, staggered slants of rain with little gold splashes.
static void TimelyRain(const FInk& V)
{
    const float S=V.Target.Size,A=V.Gain*V.Load*Fall(V.T,.54f);
    if(A<.005f)return;
    const FVector P=V.Target.Ground()+Up(4),Slant(-.05f*S,-.24f*S,1.47f*S);
    for(int32 I=0;I<6+V.Detail*3;++I)
    {
        const float Phase=(V.T+.22f-.033f*(I%9))/.36f,Q=Clamp01(Phase);
        const FVector D=Dial(I*2.4f);
        const bool Outer=I%3!=0 && FMath::Abs(float(D.Y))>.68f;
        const FVector Foot=P+D*S*(Outer?.87f:.36f+.17f*(I%3));
        const float B=A*Smooth(Q*3)*Fall(Q-.67f,.33f);
        V.Air.Beam(Foot+Slant*((Outer?1.24f:1.16f)-Q),Foot+Slant*(1-Q),.3f,Outer?3.7f:2.4f,
                   I%3?0x87f6df:0xffdc86,0,B*.63f);
        const float Pool=Smooth((Q-.68f)/.32f);
        Fleck(V.Ground,Foot,FVector(0,S*(.06f+.12f*Pool),0),FVector(4,0,0),
              0xffcf62,A*Pool);
        // Only the outer drops break the surface. Each crest grows from
        // the actual landing point and fades on its own clock.
        if(!Outer || V.Detail==0 || Phase<=.94f || Phase>=1.57f)continue;
        const float Age=(Phase-.94f)/.63f,Radius=S*(.046f+.25f*Smooth(Age));
        const float Crest=A*4*Age*(1-Age);
        Crescent(V.Air,Foot,FVector(0,Radius,0),FVector(Radius,0,0),
                 .38f,5.63f,.46f,0x56ecc6,Crest*.45f,6+V.Detail,false);
        Fleck(V.Air,Foot+Up(S*.35f*Age*(1-Age)),Up(S*.079f),FVector(0,S*.022f,0),
              0xffeb93,Crest*.56f);
    }
}

// An Daoquan. Three gold pinpoints draw inwards and release jade light.
static void GoldNeedles(const FInk& V)
{
    const float S=V.Target.Size,A=V.Gain*V.Load*Fall(V.T,.4f);
    if(A<.005f)return;
    const FVector P=Front(V.Target,.33f)+FVector(-CP,0,SP)*(V.Study?S*.77f:0.f);
    for(int32 I=-1;I<=1;++I)
    {
        const float Q=Smooth((V.T+.21f-.033f*I)/.29f);
        const FVector Axis=FVector(.12f*S,I*(V.Study?1.04f:.67f)*S,S*(I==0?(V.Study?.77f:1.04f):.67f));
        const FVector Tip=P+Axis*(.91f-.76f*Q);
        const FVector Tail=Tip+Axis*(.18f+.33f*Q);
        V.Air.Beam(Tip,Tail,.35f,2.8f,0xffdd78,A*.78f,A*.56f);
        Fleck(V.Air,Tail,Axis*.14f,ScreenAxis(3.8,2.4*I),0xffe68e,A*.79f);
        const float Echo=Smooth((V.T+.01f)/.29f);
        Fleck(V.Air,P+Axis*(.15f+.65f*Echo),Axis*.36f,ScreenAxis(4,2.5*I),
              0x58ffc1,A*Echo*.74f);
    }
}

// Gu Dasao. Two warm pennant-shaped guards fold over the ally's flanks.
static void Escort(const FInk& V)
{
    const float S=V.Target.Size,Q=Smooth((V.T+.18f)/.24f);
    const float A=V.Gain*V.Load*Fall(V.T,.5f);
    if(A<.005f)return;
    const FVector P=V.Target.Ground()+Up(S*.07f);
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const FVector X=FVector(-S*.15f,Sign*S,0);
        const FVector Foot=P+X*(.14f+.12f*Q),Bend=P+X*(1.07f-.38f*Q)+Up(.33f*S);
        const FVector Peak=Bend+Up(S*(.28f+.36f*Q))+X*.063f;
        const FVector Inset=Bend-X*.21f+Up(.13f*S);
        V.Ground.Triangle(Peak,Bend,Inset,0xf2712e,A*.72f,A*.42f,0);
        V.Ground.Triangle(Foot,Inset,Bend,0xe8512a,A*.84f,0,A*.49f);
        V.Air.Beam(Foot,Bend,1.f,3.4f,0xffbf4c,A*.13f,A*.42f);
        V.Air.Beam(Bend,Peak,3.4f,1.f,0xffd689,A*.42f,A*.06f);
        if(V.Detail>0)V.Air.Beam(Bend-X*.13f,Peak-X*.13f,2.f,0,0xffad45,A*.33f,0);
    }
}

// Wu Song. The right blade leads the left wrist on the rig by about .06 s.
// Each cut is drawn from its entry point to the far side, never a static X.
static void CrossCut(const FInk& V)
{
    const float S=V.Target.Size;
    const FVector P=Front(V.Target,.68f);
    const int32 Steps=4+V.Detail;
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const float T=V.T-.031f*Sign,Q=Smooth((T+.103f)/.169f);
        const float A=V.Gain*Smooth((T+.107f)/.088f)*Fall(T,.285f);
        if(A<.005f)continue;
        // The amber blade clears the shoulder before the colder return
        // cut. Each stroke continues to retract along its own bowed edge.
        const uint32 Hue=Sign<0?0xff7328:0x49c2ff;
        const FVector D=ScreenAxis(Sign*S*.70f,S*.56f);
        const FVector Side=ScreenAxis(-.625f*Sign,.781f);
        const auto At=[&](float U){return P+D*(2*U-1)+Side*(S*.133f*4*U*(1-U));};
        const float Begin=.5f*Smooth(T/.27f),Span=Q-Begin;
        if(Span<=.001f)continue;
        FVector Last=At(Begin),Back=Last;
        float Weight=0;
        for(int32 I=1;I<=Steps;++I)
        {
            const float U=float(I)/Steps,W=4*U*(1-U);
            const FVector Next=At(Begin+Span*U);
            const FVector Outer=Next-Side*(S*.15f*Span*W);
            if(I>1)V.Air.Triangle(Last,Back,Next,Hue,A*.42f*Weight,0,A*.42f*W);
            if(I<Steps)V.Air.Triangle(Next,Back,Outer,Hue,A*.42f*W,0,0);
            V.Air.Beam(Last,Next,.2f+2.8f*Weight,.2f+2.8f*W,0xfff3db,A*.53f*Weight,A*.53f*W);
            Last=Next;
            Back=Outer;
            Weight=W;
        }
        if(V.Detail>0)
        {
            const FVector End=Last+D*(.22f*Smooth(T/.26f));
            Fleck(V.Air,End,D*.19f,Side*(S*.031f),Hue,A*.49f);
            Fleck(V.Air,End,Side*(S*.091f),D*.019f,0xfff0d3,A*.43f);
        }
    }
}

// Guan Sheng. A broad jade guandao cleaves horizontally across the line,
// leaving a shorter, heavier brass stroke beneath the main cut.
static void RiverBlade(const FInk& V)
{
    const float S=V.Target.Size,T=V.T,Q=Smooth((T+.14f)/.34f);
    const float A=V.Gain*Smooth((T+.15f)/.14f)*Fall(T,.34f);
    const FVector P=V.Target.Point(.46f);
    const FVector X(-S*.39f,0,-S*.12f),Y(0,S*(.87f+.54f*Q),S*.14f);
    const float Span=.75f+1.98f*Smooth((T+.13f)/.21f);
    const float Tip=-.69f+2.96f*Q;
    Crescent(V.Air,P,X,Y,Tip-Span,Span,.37f,0x43eb99,A*.43f,10+V.Detail*3,false);
    Crescent(V.Air,P-Up(S*.095f),X*.97f,Y*.95f,Tip-Span*.91f,Span*.73f,
             .13f,0xffdc62,A*.49f,7+V.Detail*2,false);
}

// Lu Junyi. The staff drives staggered, broken seams out from his own feet.
static void QilinQuake(const FInk& V)
{
    const float S=V.H.Size,A=V.Gain*V.Load*Fall(V.T,.55f);
    const FVector P=V.H.Ground()+Up(4);
    const int32 N=5+V.Detail;
    for(int32 I=0;I<N;++I)
    {
        const float Q=Smooth((V.T+.045f-.014f*(I%3))/.25f);
        FVector D=Dial(I*6.283185f/N+.49f),Side=Across(D);
        if(V.Study){D.X*=.44f;Side.X*=.44f;}
        const FVector Base=P+D*S*.34f;
        const FVector Joint=Base+(D*.57f+Side*.16f)*S*Q;
        const FVector Peak=Base+(D*.88f-Side*.085f)*S*Q;
        const FVector End=Base+(D*(1.32f+.22f*(I%3))+Side*.04f)*S*Q;
        const float B=A*Smooth(Q*4);
        if(B<.005f)continue;
        V.Ground.Beam(Base,Joint,8,6,0xb76623,B*.86f,B);
        V.Ground.Beam(Joint,Peak,6,5,0xffb33c,B,B);
        V.Ground.Beam(Peak,End,5,.25f,0xffdf71,B,B*.25f);
        V.Air.Beam(Joint,Peak,2,1,0xffec8d,B*.52f,B*.26f);
        if(V.Detail>0)V.Air.Triangle(Peak,Peak+Side*9,Peak+Up(S*.48f*Q)+D*14,
                                      0xffca52,B*.33f,B*.11f,0);
    }
}

// Li Kui. Heavy descending axes leave two parallel embers in the ground.
static void AxeFall(const FInk& V)
{
    const float S=V.Target.Size;
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const float T=V.T-.021f*Sign,Q=Smooth((T+.14f)/.2f);
        const float A=V.Gain*Smooth((T+.13f)/.13f)*Fall(T,.38f);
        if(A<.005f)continue;
        const FVector Base=Front(V.Target,.12f)+FVector(0,S*.31f*Sign,0);
        const FVector Top=Base+ScreenAxis(.20f*Sign*S,-1.08f*S);
        const FVector Edge=Top+(Base-Top)*Q;
        const FVector Start=Top+(Base-Top)*Smooth(T/.22f);
        const FVector Corner=Edge+ScreenAxis(.16f*S*Sign,-.24f*S);
        V.Air.Triangle(Start,Edge,Corner,0xff4314,0,A*.7f,A*.14f);
        V.Air.Beam(Start,Edge,.2f,4.4f,0xffaa41,A*.04f,A*.54f);
        const FVector P=V.Target.Ground()+Up(4)+FVector(0,S*.31f*Sign,0);
        Fleck(V.Ground,P,FVector(.69f*S,0,0),FVector(0,7,0),0xfb6524,A*Q);
        for(int32 J=0;J<=V.Detail;++J)
        {
            const float B=Clamp01((T-.025f*J)/.34f);
            const FVector Fly=FVector((J-1)*.34f,Sign*.53f,2.65f*(1-B))*S*B;
            V.Air.Beam(P+Fly*.68f,P+Fly,.5f,3,0xff8d28,0,A*B*.87f);
        }
    }
}

// Huyan Zhuo. Angular paired whips close into a segmented steel octagon.
static void IronLock(const FInk& V)
{
    const float S=V.Target.Size,Q=Smooth((V.T+.21f)/.27f);
    const float A=V.Gain*V.Load*Fall(V.T,.43f),R=S*(.94f-.43f*Q);
    if(A<.005f)return;
    const FVector P=Front(V.Target,.56f);
    for(int32 I=0;I<8;++I)
    {
        const float Angle=I*.78539816f+.39f+.45f*(1-Q);
        auto At=[&](float U){return P+ScreenAxis(FMath::Cos(U)*R,FMath::Sin(U)*R*.73f);};
        const FVector Start=At(Angle),End=At(Angle+.66f);
        V.Air.Beam(Start,End,2.1f,5,0x82a6ff,A*.13f,A*.43f);
        Fleck(V.Air,End,(End-Start)*.24f,(End-P)*.083f,0xffd38a,A*.7f);
        if((I%2)==0)
            V.Air.Beam(End,End+(End-P)*(.62f*(1-Q)+.3f),3.2f,.35f,0xaeeaff,A*.43f,0);
    }
}

// Zhang Shun. A short blade breaks the surface through two converging wakes.
static void DivingEdge(const FInk& V)
{
    const float S=V.Target.Size,T=V.T,Q=Smooth((T+.18f)/.33f);
    const float A=V.Gain*V.Load*Fall(T,.37f);
    if(A<.005f)return;
    const FVector F=Facing(V.H),Side=Across(F),P=V.Target.Ground()+Up(4);
    const FVector Tip=P+F*S*(1.29f*Q-.62f);
    // The water peels away from the moving prow. The spray is released
    // from the same bow wave and falls back onto the board.
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const FVector Wing=Side*(S*Sign),Wake=F*S;
        const auto At=[&](float U){return Tip+Wing*(U*(.99f-.25f*U))-Wake*(U*U);};
        const int32 N=3+V.Detail;
        FVector Foot=Tip,Ridge=Tip;
        float Light=0;
        for(int32 I=1;I<=N;++I)
        {
            const float U=float(I)/N,W=4*U*(1-U),B=W*A;
            const FVector Next=At(U);
            const FVector Crest=Next+(Wing*.12f+Up(S*(.12f+.24f*Q)))*W;
            if(I>1)V.Air.Triangle(Foot,Ridge,Crest,0x21b4dc,0,Light*.41f,B*.41f);
            if(I<N)V.Air.Triangle(Foot,Crest,Next,0x21b4dc,0,B*.41f,0);
            V.Air.Beam(Ridge,Crest,2.1f,2.1f,0xa5ffed,Light*.43f,B*.43f);
            Foot=Next;
            Ridge=Crest;
            Light=B;
        }
        if(V.Detail>0)V.Air.Beam(Tip,At(.79f),3.2f,.3f,0x5ee9ff,A*.49f,0);
        for(int32 J=0;J<V.Detail;++J)
        {
            const float U=Clamp01((T+.05f-.046f*J)/.31f);
            const FVector Spray=At(.31f+.19f*J)+Wing*(.33f*U)+Up(S*2.12f*U*(1-U));
            Fleck(V.Air,Spray,Wing*.051f+Up(S*.063f),ScreenAxis(2.2f*Sign,1.6f),
                  0xbafffc,A*.47f*Smooth(5*U)*Fall(U-.66f,.34f));
        }
    }
    const FVector X=ScreenAxis(S*.37f,-S*.49f);
    Fleck(V.Air,Front(V.Target,.28f)+X*(1.37f*Q-.55f),X,ScreenAxis(5,4),0xbcffff,A*.69f);
}

// Shi Jin. Three flowing crests echo the upward travel of his three-point blade.
static void DragonTide(const FInk& V)
{
    const float S=V.Target.Size;
    const FVector P=Front(V.Target,.08f);
    for(int32 I=-1;I<=1;++I)
    {
        const float T=V.T+.022f*I,Q=Smooth((T+.15f)/.31f);
        const float A=V.Gain*Smooth((T+.15f)/.17f)*Fall(T,.38f);
        if(A<.005f)continue;
        // Three serpentine washes, each ending in a three-pronged
        // flourish. Keep the middle gold and the outer two jade.
        const uint32 Hue=I?0x28bfae:0xff9827;
        const float Height=S*(I==0?.96f:.76f);
        const int32 Steps=5+V.Detail;
        const auto At=[&](float U){
            const float Curl=FMath::Sin(U*6.28f-.47f)*.105f;
            return P+ScreenAxis(S*(I*(.24f+.44f*U)+Curl),-Height*U);
        };
        const float Begin=Smooth(T/.38f);
        FVector Last=At(Begin),Back=Last;
        float Light=0;
        for(int32 J=1;J<=Steps;++J)
        {
            const float U=float(J)/Steps,W=4*U*(1-U);
            const FVector Next=At(Begin+(Q-Begin)*U);
            const FVector Rim=Next+ScreenAxis(.16f*S*W,0);
            if(J>1)V.Air.Triangle(Last,Back,Next,Hue,A*.39f*Light,0,A*.39f*W);
            if(J<Steps)V.Air.Triangle(Next,Back,Rim,Hue,A*.39f*W,0,0);
            V.Air.Beam(Last,Next,2,2,I?0x83ffde:0xffdb84,A*.41f*Light,A*.41f*W);
            Last=Next;
            Back=Rim;
            Light=W;
        }
        Fleck(V.Air,Last,ScreenAxis(.036f*S,-.105f*S),ScreenAxis(.045f*S,.012f*S),0xffdc72,A*.49f);
        if(V.Detail>0)
        {
            for(int32 Sign=-1;Sign<=1;Sign+=2)
            {
                const FVector Horn=ScreenAxis(S*.12f*Sign,-S*(.05f+.06f*Q));
                V.Air.Beam(Last,Last+Horn,2.4f,.1f,0xffba40,A*.48f*Q,0);
            }
        }
    }
}

// Yang Zhi. Twin vanes open beyond the lead target only on a piercing shot.
static void PiercingShot(const FInk& V)
{
    const float T=V.T,S=V.Target.Size,Q=Smooth((T+.1f)/.22f);
    const float A=V.Gain*Smooth((T+.15f)/.14f)*Fall(T,.34f);
    if(A<.005f)return;
    const FVector F=V.Study && V.Socket?(V.Socket->Tip-V.Socket->Guard).GetSafeNormal():
        (V.Target.Ground()-V.H.Ground()).GetSafeNormal();
    const FVector Side=Across(F);
    const float Range=V.Marks>1?1.11f:.49f;
    const FVector P=Front(V.Target,.72f)+F*S*((Range+.55f)*Q-.55f);
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const FVector Edge=P+(Side*(Sign*.32f)-F*.44f)*S;
        const FVector Base=P-F*(S*.31f);
        V.Air.Triangle(P,Edge,Base,0x5ae89a,A*.57f,0,A*.13f);
        V.Air.Beam(P,Edge,3.2f,.25f,0xffdf7f,A*.62f,0);
        V.Air.Beam(Edge,Edge-F*S*.63f,3,.1f,0x81f3be,A*.49f,0);
        if(V.Detail>0)V.Air.Beam(Base,Edge-F*S*.29f,2,.1f,0x7fffca,A*.36f,0);
    }
    Fleck(V.Air,P,F*S*.45f,Side*3.5f,0xffe38d,A*.52f);
}

// Wu Yong. A pair of brass strands meet at each joint. Only the original
// ray draws the branch to every enemy touched along the line.
static void LinkedScheme(const FInk& V)
{
    const float T=V.T,A=V.Gain*V.Load*Fall(T,.36f);
    if(A<.005f)return;
    const FVector Root=V.Study&&V.Socket?V.Socket->Tip:V.H.Point(.66f);
    const FVector Path=V.Target.Point(.65f)-Root;
    const FVector Side=FVector::CrossProduct(Path,FVector(-CP,0,SP)).GetSafeNormal();
    const int32 N=5+2*V.Detail;
    const float Wave=Smooth((T+.26f)/.34f);
    for(int32 I=0;I<N;++I)
    {
        const float U=(I+.5f)/N,B=A*Smooth((Wave-U+.08f)*N);
        if(B<.005f)continue;
        const FVector P=Root+Path*U+Up(22*U*(1-U));
        const FVector D=Path*(.47f/N);
        const FVector W=Side*((I%2?.061f:.114f)*V.H.Size*(1+.28f*FMath::Sin(U*11+T*22)));
        for(int32 Sign=-1;Sign<=1;Sign+=2)
        {
            const FVector Link=P+W*Sign;
            V.Air.Beam(P-D,Link,1,2.5f,0xfaab43,B*.12f,B*.48f);
            V.Air.Beam(Link,P+D,2.5f,1,0xffea9f,B*.48f,B*.19f);
        }
    }
}

// Hua Rong. One fletching for each arrow in the volley. They fan out near
// the bow and fade before the projectiles reach their separate marks.
static void GooseFeathers(const FInk& V)
{
    const float S=V.H.Size,Q=Smooth((V.Fire+.17f)/.39f);
    const float A=V.Gain*V.Load*Fall(V.T,.24f);
    if(A<.005f)return;
    const int32 N=FMath::Clamp(V.Marks,1,3);
    const FVector Base=Front(V.H,.43f);
    for(int32 I=0;I<N;++I)
    {
        const float Slot=I-(N-1)*.5f;
        const FVector Axis=ScreenAxis(S*Slot*(.25f+.32f*Q),-S*(.68f-.13f*FMath::Abs(Slot)));
        const FVector Foot=Base+Axis*(.02f+.39f*Q)+ScreenAxis(S*.14f*Slot,0);
        V.Air.Beam(Foot,Foot+Axis,2.5f,.4f,0xd9fbff,A*.55f,A*.24f);
        for(int32 J=0;J<2+V.Detail;++J)
        {
            const float U=(J+.9f)/(3+V.Detail);
            const FVector P=Foot+Axis*U,W=ScreenAxis(S*.074f,S*.064f*Slot);
            V.Air.Triangle(P,P+W+Axis*.21f,P-W+Axis*.21f,0x49d8ff,A*.47f,0,0);
        }
    }
}

// Shi Qian. The two hooked strokes draw in from opposite sides and vanish.
static void NightHooks(const FInk& V)
{
    const float T=V.T,S=V.Target.Size,Q=Smooth((T+.18f)/.29f);
    const float A=V.Gain*Smooth((T+.19f)/.16f)*Fall(T,.34f);
    if(A<.005f)return;
    const FVector P=Front(V.Target,.56f);
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const FVector Grip=P+ScreenAxis(Sign*S*(1.07f-.61f*Q),-Sign*S*.055f);
        const FVector X=ScreenAxis(Sign*S*.29f,0),Y=ScreenAxis(0,Sign*S*.27f);
        Crescent(V.Air,Grip,X,Y,-1.96f+.41f*Q,2.3f+1.95f*Q,.37f,
                 0xad7cff,A*.43f,8+2*V.Detail,false);
        V.Air.Beam(Grip-Y,Grip-Y-X*1.54f,2.8f,0,0xcdadff,A*.46f,0);
        Fleck(V.Air,Grip-X*.71f+Y*.46f,X*.35f,Y*.095f,0xffd189,A*.53f*Q);
    }
}

// Hu Sanniang. The loop contracts on the victim as its gold knot winds down.
static void RedSnare(const FInk& V)
{
    const float T=V.T,S=V.Target.Size,Q=Smooth((T+.29f)/.37f);
    const float A=V.Gain*V.Load*Fall(T,.48f);
    if(A<.005f)return;
    // The knot leads the coil. A thin gold seam follows the red silk
    // through the turn, then tightens in opposition to the two free ends.
    const float Falloff=Smooth(T/.42f);
    const FVector P=V.Target.Ground()+Up(S*(.21f+.32f*Q-.13f*Falloff));
    const float R=S*(1.23f-.62f*Q+.08f*Falloff);
    const FVector X(R,0,0),Y(0,R,S*(.26f-.17f*Falloff));
    const float Knot=-1.33f-2.68f*Q-.64f*Falloff;
    const int32 N=13+V.Detail*4;
    const float W=FMath::Clamp(.084f*S,4.8f,10.f);
    FVector Last=P+X*FMath::Cos(Knot)+Y*FMath::Sin(Knot);
    const FVector Tail=ScreenAxis(.84f,.54f);
    const FVector Side=ScreenAxis(-.54f,.84f);
    Fleck(V.Air,Last,Tail*(W*1.9f),Side*(W*.81f),0xffcd53,A*.65f);
    if(V.Detail>0)
    {
        for(int32 Sign=-1;Sign<=1;Sign+=2)
        {
            const FVector Bend=Last+Tail*(S*.17f)+Side*(Sign*S*.072f);
            const FVector End=Bend+ScreenAxis(S*(.13f+.12f*Falloff),S*(.11f*Sign-.08f*Q));
            V.Ground.Beam(Last,Bend,W*.34f,W*.89f,0xc01843,0,A*.88f);
            V.Ground.Beam(Bend,End,W*.89f,.24f,0xfa3145,A*.88f,A*.20f);
            V.Air.Beam(Bend,End,2.1f,.31f,0xff8e4d,A*.46f,0);
        }
    }
    float Previous=1;
    for(int32 I=1;I<=N;++I)
    {
        const float U=float(I)/N,Angle=Knot-7.53f*U;
        const FVector Next=P+X*FMath::Cos(Angle)+Y*FMath::Sin(Angle)-Up(S*.21f*U);
        const float Light=(.76f+.24f*FMath::Cos(26.f*U-10.f*Q))*Fall(U-.74f,.26f);
        V.Ground.Beam(Last,Next,W*Previous,W*Light,0xbb1036,A*.91f*Previous,A*.91f*Light);
        V.Air.Beam(Last,Next,W*.52f,W*.52f,0xff2647,A*.39f*Previous,A*.39f*Light);
        if(V.Detail>0)
        {
            const FVector Hem=Up(W*.39f);
            V.Air.Beam(Last+Hem,Next+Hem,1.5f,1.5f,0xffab41,A*.31f*Previous,A*.31f*Light);
        }
        Last=Next;
        Previous=Light;
    }
}

// Ling Zhen. Low, staggered parabolas and soot marks follow the central shot.
// Show the brief flash on the mouth of the gun, not at the later impact.
// The smaller, cool crescent marks the stone as it leaves Zhang Qing's hand.
static void LaunchFlash(const FInk& V,bool Cannon)
{
    if(!V.Socket)return;
    const float A=V.Gain*V.Load*Smooth((V.Fire+.072f)/.07f)*Fall(V.Fire,Cannon?.145f:.119f);
    if(A<.005f)return;
    const float Q=Smooth((V.Fire+.036f)/.145f);
    const FVector P=V.Socket->Tip+FVector(-CP,0,SP)*(V.H.Size*.17f);
    float Radius=V.H.Size*(Cannon?.25f:.14f);
    if(V.Study)
    {
        const float X=float(800+P.Y),Y=float(371-SP*P.X-CP*P.Z);
        const float Room=FMath::Min(FMath::Min(X-170,1010-X),FMath::Min(Y-136,706-Y));
        Radius=FMath::Min(Radius,Room*.55f);
    }
    if(Radius<1.f)return;
    const FVector X=ScreenAxis(Radius,0),Y=ScreenAxis(0,Radius);
    if(!Cannon)
    {
        Crescent(V.Air,P,X,Y,-.73f-2.31f*Q,4.56f,.38f,0xffca74,A*.47f,9,false);
        Fleck(V.Air,P,X*.51f-Y*.38f,Y*.17f,0xb9f3ff,A*.58f);
        return;
    }
    const int32 Count=5+V.Detail;
    for(int32 I=0;I<Count;++I)
    {
        const float Angle=6.283185f*I/Count+.27f*Q;
        const FVector D=X*FMath::Cos(Angle)+Y*FMath::Sin(Angle);
        const FVector W=Y*FMath::Cos(Angle)-X*FMath::Sin(Angle);
        const FVector Base=P+D*(.13f+.51f*Q);
        const FVector End=P+D*((I%2?.67f:1.f)+.68f*Q);
        V.Air.Triangle(Base-W*.19f,Base+W*.19f,End,0xff6323,A*.34f,A*.26f,0);
        V.Air.Beam(Base,End,3,.35f,0xffde7e,A*.58f,0);
    }
    Fleck(V.Air,P,X*(.89f+.31f*Q),Y*.16f,0xffbf4d,A*.58f);
    Fleck(V.Air,P,Y*.49f,X*.29f,0xffefac,A*.48f);
}

static void CannonScatter(const FInk& V)
{
    LaunchFlash(V,true);
    const float S=V.Target.Size,A=V.Gain*Fall(V.T,.54f);
    if(V.T<=0 || A<.005f)return;
    const FVector P=V.Target.Ground()+Up(4);
    const int32 N=5+2*V.Detail;
    for(int32 I=0;I<N;++I)
    {
        const float Q=Clamp01((V.T-.016f*(I%3))/(.28f+.05f*(I%4)));
        const float B=A*Smooth(Q*6);
        if(B<.005f)continue;
        const FVector D=Dial(I*2.4f+.41f);
        const FVector Reach=D*S*(.85f+.19f*(I%4));
        auto Ember=[&](float U){return P+Reach*U+Up(S*(1.33f+.59f*(I%4))*U*(1-U));};
        const FVector Head=Ember(Q),Tail=Ember(FMath::Max(0.f,Q-.22f));
        V.Air.Beam(Tail,Head,.3f,6.7f,0xff4f18,0,B*.44f);
        Fleck(V.Air,Head,(Head-Tail)*.31f,ScreenAxis(2.4,3.7),0xffcd51,B*.87f);
        Fleck(V.Ground,P+Reach*.74f,D*S*.33f,Across(D)*7,0x941c07,B*.84f);
        if(V.Detail>0)Fleck(V.Ground,P+Reach*.74f,D*S*.22f,Across(D)*3,0xff8433,B*.86f);
    }
}

// Zhang Qing. Receding skips at the first impact are counted from the
// recorded ricochets. The ordinary chain pass connects the actual targets.
static void SkippingStone(const FInk& V)
{
    LaunchFlash(V,false);
    const float S=V.Target.Size;
    const int32 N=FMath::Clamp(V.Marks,1,3);
    for(int32 I=0;I<N;++I)
    {
        const float T=V.T-.058f*I,Q=Smooth((T+.035f)/.33f);
        const float A=V.Gain*Smooth((T+.038f)/.087f)*Fall(T,.28f);
        if(A<.005f)continue;
        const FVector P=Front(V.Target,.68f-.19f*I);
        const float R=(.28f+Q*.68f)*S*(1-.15f*I);
        const FVector X=ScreenAxis(R,-R*.18f),Y=ScreenAxis(R*.04f,R*.23f);
        const float Arc=.72f+I*2.83f+Q*2.28f;
        Crescent(V.Air,P,X,Y,Arc-3.75f,3.75f,.21f,0xffba49,A*.52f,6+V.Detail,false);
        const FVector Chip=P+X*FMath::Cos(Arc)+Y*FMath::Sin(Arc);
        Fleck(V.Air,Chip,ScreenAxis(9,-7),ScreenAxis(3,3.7),0xffecad,A*.66f);
    }
}

// Dai Zong. Two strips of gold rush across the floor in long, offset strides.
static void DivineStride(const FInk& V)
{
    const float T=V.T,S=V.Target.Size,A=V.Gain*V.Load*Fall(T,.39f);
    if(A<.005f)return;
    const FVector P=V.Target.Ground()+Up(5);
    const FVector F=(V.Target.Ground()-V.H.Ground()).GetSafeNormal(),Side=Across(F);
    for(int32 Sign=-1;Sign<=1;Sign+=2)
    {
        const float Q=Smooth((T+.29f-.041f*Sign)/.52f);
        const FVector Head=P+(F*(2.09f*Q-1.09f)+Side*(.34f*Sign))*S;
        const FVector Heel=Head-F*(S*.86f);
        const FVector Tip=Head+(Side*(.17f*Sign)-F*.26f)*S;
        V.Ground.Triangle(Heel,Tip,Head,0xf09e32,0,A*.61f,A*.93f);
        V.Air.Beam(Heel,Head,.3f,3.5f,0xffd967,0,A*.59f);
        V.Air.Beam(Tip,Head,1,3,0xffed99,A*.14f,A*.53f);
        for(int32 I=0;I<2+V.Detail;++I)
        {
            const FVector Stamp=Head-F*S*(I*.24f+.33f)+Up(S*(.08f+.54f*Q)*(1-I*.19f));
            Fleck(V.Air,Stamp,F*S*.17f,Side*S*.063f,0xffc344,A*(.39f-.067f*I));
        }
    }
}

static void Draw(const FInk& V,const FString& Id,const TArray<FEdge>& Edges)
{
    if(Id==TEXT("moon"))Channel(V,0xd1acff,true);
    else if(Id==TEXT("arrow") || Id==TEXT("rime"))Channel(V,0x89ffe1,true);
    else if(Id==TEXT("ember"))Channel(V,0xff7522,true);
    else if(Id==TEXT("oak"))Channel(V,0xffbf54,false);
    else if(Id==TEXT("thorn") || Id==TEXT("ash") || Id==TEXT("forge"))
    {
        const uint32 Hue=Id==TEXT("ash")?0xff4661:0xff9435;
        Channel(V,Hue,false);
        // A second blade uses its own animated socket. Do not mirror
        // the main one when the figure turns or a weapon is occluded.
        if(Edges.Num()>1)
        {
            FInk Other=V;
            Other.Socket=&Edges[1];
            Other.Fire-=.031f;
            Channel(Other,Id==TEXT("thorn")?0x69ccff:Hue,false);
        }
    }
    if(Id==TEXT("wolf"))SnowSweep(V);
    else if(Id==TEXT("moon"))SwallowShot(V);
    else if(Id==TEXT("frost"))FiveThunder(V);
    else if(Id==TEXT("oak"))LotusWard(V);
    else if(Id==TEXT("warden"))Breakwater(V);
    else if(Id==TEXT("sage"))WineSplash(V);
    else if(Id==TEXT("halo"))TimelyRain(V);
    else if(Id==TEXT("lyra"))GoldNeedles(V);
    else if(Id==TEXT("fang"))Escort(V);
    else if(Id==TEXT("thorn"))CrossCut(V);
    else if(Id==TEXT("knight"))RiverBlade(V);
    else if(Id==TEXT("lion"))QilinQuake(V);
    else if(Id==TEXT("forge"))AxeFall(V);
    else if(Id==TEXT("tusk"))IronLock(V);
    else if(Id==TEXT("veil"))DivingEdge(V);
    else if(Id==TEXT("page"))DragonTide(V);
    else if(Id==TEXT("arrow"))PiercingShot(V);
    else if(Id==TEXT("solar"))LinkedScheme(V);
    else if(Id==TEXT("rime"))GooseFeathers(V);
    else if(Id==TEXT("swift"))NightHooks(V);
    else if(Id==TEXT("ash"))RedSnare(V);
    else if(Id==TEXT("ember"))CannonScatter(V);
    else if(Id==TEXT("falcon"))SkippingStone(V);
    else if(Id==TEXT("shen"))DivineStride(V);
}

// Reserve enough room beyond the actual muzzle for the entire afterimage.
// Facing the camera, flight is short and low. In profile, the same weapon
// often reaches close to the left or right boundary of the study window.
static void AimFocus(FBody& Focus,const FBody& H,const FEdge& Edge,const FString& Id,float Height)
{
    const FVector D=Id==TEXT("swift") || Id==TEXT("falcon")?Facing(H):
        (Edge.Tip-Edge.Guard).GetSafeNormal();
    const float X=float(800+Edge.Tip.Y),Y=float(371-SP*Edge.Tip.X-CP*Edge.Tip.Z);
    const float U=float(D.Y),V=float(-SP*D.X-CP*D.Z);
    const float Length=FMath::Max(.01f,FMath::Sqrt(U*U+V*V));
    const float DX=U/Length,DY=V/Length;
    const auto Run=[](float P,float Step,float Start,float End)
    {
        if(FMath::Abs(Step)<.001f)return 10000.f;
        return FMath::Max(0.f,((Step>0?End:Start)-P)/Step);
    };
    const float Free=FMath::Min(Run(X,DX,173,1007),Run(Y,DY,136,706));
    const float Reach=FMath::Min(H.Size*.67f,Free*.47f);
    const float AimX=X+DX*Reach,AimY=Y+DY*Reach;
    // The cannon's ground lift and spark shoulders are fixed-size. Keep
    // this padding separate from the spread, which scales with the focus.
    const float Pad=Id==TEXT("ember")?7.f:0.f;
    const float Side=FMath::Min(AimX-173,1007-AimX),Vertical=FMath::Min(AimY-136-Pad,706-AimY);
    const float Span=Id==TEXT("moon") || Id==TEXT("swift")?.51f:1.36f;
    Focus.Size=FMath::Clamp(FMath::Min(Side/1.46f,Vertical/Span),8.f,H.Size*.64f);
    Focus.X=AimX;
    Focus.Y=AimY+float(CP)*Height*Focus.Size;
}

// A study has no combat projectile pass. Draw the shaft and leading edge
// from the sampled release socket. The focus is just a point in empty space.
static void StudyFlight(const FInk& V,float Height,uint32 Hue,bool Bolt,bool Swallow)
{
    if(V.Fire<0 || V.T>0 || V.Travel<=0 || !V.Socket)return;
    const float Q=Clamp01(V.Fire/V.Travel);
    const float B=V.Gain*Smooth(Q*5)*Fall(Q-.78f,.22f);
    if(B<.005f)return;
    const FVector Root=V.Socket->Tip,Delta=Front(V.Target,Height)-Root;
    const auto At=[&](float U){return Root+Delta*U+Up(V.Target.Size*.21f*U*(1-U));};
    const FVector Head=At(Q),Tail=At(FMath::Max(0.f,Q-.43f));
    if(Swallow)
    {
        // The silhouette passes over the dark sash when firing towards
        // the viewer. A narrow two-tone wake keeps the shaft readable.
        const FVector Past=At(FMath::Max(0.f,Q-.73f));
        V.Ground.Beam(Past,Head,.6f,10.f,0x271245,0,B*.89f);
        V.Air.Beam(Past,Head,.4f,8.5f,0x975bff,0,B*.32f);
    }
    V.Air.Beam(Tail,Head,.25f,11,Hue,0,B*.29f);
    V.Air.Beam(Tail,Head,.3f,3.5f,0xfff1cf,0,B*.74f);
    if(Bolt)
    {
        const FVector Axis=Head-Tail;
        const FVector Along=ScreenAxis(Axis.Y,-SP*Axis.X-CP*Axis.Z).GetSafeNormal();
        const FVector Side=FVector::CrossProduct(Along,FVector(-CP,0,SP)).GetSafeNormal();
        const float L=FMath::Clamp(V.Target.Size*.115f,3.f,14.f);
        const FVector Point=Head+Along*L,Neck=Head-Along*(L*.16f);
        for(int32 Sign=-1;Sign<=1;Sign+=2)
        {
            const FVector Wing=Head+(Side*(.58f*Sign)-Along*.63f)*L;
            V.Ground.Triangle(Point,Neck,Wing,0x31144d,B*.68f,B*.87f,B*.72f);
            V.Air.Beam(Point,Wing,2.9f,1.1f,Hue,B*.78f,B*.45f);
        }
        V.Air.Beam(Neck,Point,2.9f,.64f,0xffe5b0,B*.36f,B*.82f);
    }
    else Fleck(V.Air,Head,ScreenAxis(9,0),ScreenAxis(0,4),Hue,B*.66f);
}
}

void Signature(FBrush& Ground,FBrush& Air,const FBody& H,const FBody& Target,
               const FEvent& E,float Now,int32 Quality,bool Crowd)
{
    if(Now<E.Time || Now>E.Impact+.55f || (E.Cut>=0 && Now>=E.Cut))return;
    const float Cut=E.Cut<0?1.f:Smooth((E.Cut-Now)/.048f);
    const SkillArt::FInk V{Ground,Air,H,Target,H.Edges.Num()?&H.Edges[0]:nullptr,
        Now-E.Impact,Now-E.Release,E.Impact-E.Release,
        Smooth((Now-E.Time)/FMath::Max(.03f,E.Release-E.Time)),Cut*(Crowd?.75f:1.f),
        FMath::Clamp(Quality-(Crowd?1:0),0,2),E.Targets.Num(),false};
    SkillArt::Draw(V,H.Id,H.Edges);
}

void StudySignature(FBrush& Ground,FBrush& Air,const FString& Id,float X,float Y,float Size,
                    float Yaw,float Time,int32 Quality,const TArray<FEdge>& Edges)
{
    // Match StudyPhase exactly up to release at 1.32 * 7/12. Ease the
    // remaining half back to real time, leaving the loop seam empty.
    const float Age=FMath::Fmod(Time,1.8f),Elapsed=Age-.77f;
    if(Age<.004f || Age>=1.73f || Size<=0)return;
    const float Fire=Elapsed*(1.f/2.2f+.33f*FMath::Max(0.f,Elapsed));
    const bool Fly=Id==TEXT("moon") || Id==TEXT("rime") || Id==TEXT("arrow") ||
        Id==TEXT("ember") || Id==TEXT("falcon") || Id==TEXT("swift");
    const float Travel=Fly?.14f:0.f;
    if(Fire>Travel+.55f)return;
    const bool Self=Id==TEXT("oak") || Id==TEXT("sage") || Id==TEXT("halo") ||
        Id==TEXT("lyra") || Id==TEXT("warden") || Id==TEXT("fang");
    const bool Broad=Id==TEXT("wolf") || Id==TEXT("lion");
    FBody H,Focus;
    H.X=X;
    H.Y=Y;
    H.Yaw=Yaw;
    H.Size=FMath::Min(Size*.82f,Broad?193.f:216.f);
    // Hold the lower contour clear of the study scrubber during rotations.
    if(Id==TEXT("lion"))H.Y=FMath::Min(Y,706.f-H.Size*.56f);
    if(Self)H.Y=FMath::Min(Y,706.f-H.Size*(Id==TEXT("sage")?.65f:.62f));
    const float Radius=Id==TEXT("tusk")?129.f:Id==TEXT("frost")?150.f:Id==TEXT("shen")?138.f:175.f;
    const float Depth=Id==TEXT("shen")?1.48f:Id==TEXT("frost")?1.07f:.83f;
    Focus.Size=Self?H.Size:FMath::Min(Size*.68f,Radius);
    Focus.X=Self?X:X+FMath::Sin(Yaw)*Size*.58f;
    Focus.Y=Self?H.Y:FMath::Min(Y-Size*(.37f-.23f*FMath::Cos(Yaw)),706.f-Focus.Size*Depth);
    // From the front, an imaginary opponent directly ahead disappears
    // behind the figure. Place these close-range impacts beside the
    // attacking hand. The offset eases to zero at both profile angles.
    if(!Fly && !Self && !Broad && Id!=TEXT("frost") && Id!=TEXT("ash") && Id!=TEXT("knight"))
    {
        const float Front=FMath::Cos(Yaw);
        const float Side=Id==TEXT("forge") || Id==TEXT("solar") || Id==TEXT("tusk")?-1.f:1.f;
        const float Spacing=Id==TEXT("solar")?.91f:.64f;
        Focus.X+=Side*Size*Spacing*Front*FMath::Abs(Front);
    }
    const float Height=Id==TEXT("ember")?0.f:Id==TEXT("swift")?.56f:.75f;
    if(Fly && Edges.Num())SkillArt::AimFocus(Focus,H,Edges[0],Id,Height);
    const int32 Marks=Id==TEXT("rime") || Id==TEXT("falcon") ? 3 : 1;
    const SkillArt::FInk V{Ground,Air,H,Focus,Edges.Num()?&Edges[0]:nullptr,
        Fire-Travel,Fire,Travel,Smooth(Age/.77f),1.f,FMath::Clamp(Quality,0,2),Marks,true};
    SkillArt::Draw(V,Id,Edges);
    if(Fly)SkillArt::StudyFlight(V,Height,Id==TEXT("ember")?0xff8129:Id==TEXT("moon")?0xcbafff:0xa3edff,
                                  Id==TEXT("arrow") || Id==TEXT("moon") || Id==TEXT("rime"),Id==TEXT("moon"));
}
}
