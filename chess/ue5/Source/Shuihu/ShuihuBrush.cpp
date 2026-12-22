#include "ShuihuScene.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInterface.h"

namespace Shuihu
{
static FVector Orbit(float A,double R)
{
    return {FMath::Sin(A)*R,FMath::Cos(A)*R,0};
}

void FBrush::Init(AActor* Owner,UMaterialInterface* Material,int32 Priority)
{
    Mesh=NewObject<UProceduralMeshComponent>(Owner);
    Owner->AddInstanceComponent(Mesh);
    Mesh->SetMobility(EComponentMobility::Movable);
    Mesh->SetAbsolute(true,true,true);
    Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Mesh->SetGenerateOverlapEvents(false);
    Mesh->SetCanEverAffectNavigation(false);
    Mesh->SetCastShadow(false);
    Mesh->SetReceivesDecals(false);
    Mesh->SetVisibleInRayTracing(false);
    Mesh->SetTranslucentSortPriority(Priority);
    Mesh->SetMaterial(0,Material);
    Mesh->RegisterComponent();
}
void FBrush::Release()
{
    if(IsValid(Mesh))Mesh->DestroyComponent();
    Mesh=nullptr;
}
void FBrush::Reset()
{
    Points.Reset(); Colors.Reset(); Indices.Reset();
}
void FBrush::Flush()
{
    if(!Mesh)return;
    if(Points.IsEmpty())
    {
        if(Mesh->IsVisible())Mesh->SetVisibility(false);
        return;
    }
    if(!Mesh->IsVisible())Mesh->SetVisibility(true);
    // Triangles are emitted in final draw order so the index stream is stable.
    const int32 N=Points.Num();
    const auto* S=Mesh->GetProcMeshSection(0);
    if(!S || S->ProcVertexBuffer.Num()!=N)
    {
        Indices.SetNumUninitialized(N);
        for(int32 I=0;I<N;++I)Indices[I]=I;
        Mesh->CreateMeshSection(0,Points,Indices,{},{},Colors,{},false);
    }
    else Mesh->UpdateMeshSection(0,Points,{},{},Colors,{});
}
void FBrush::Vertex(const FVector& P,uint32 Color,float Alpha)
{
    const auto Linear=FLinearColor::FromSRGBColor(FColor((Color>>16)&255,(Color>>8)&255,Color&255));
    FColor C=Linear.ToFColor(false);
    C.A=FMath::RoundToInt(255.f*Clamp01(Alpha));
    Points.Add(P);
    Colors.Add(C);
}
void FBrush::Triangle(const FVector& A,const FVector& B,const FVector& C,uint32 Color,float X,float Y,float Z)
{
    Vertex(A,Color,X);Vertex(B,Color,Y);Vertex(C,Color,Z);
}
void FBrush::Beam(const FVector& A,const FVector& B,float W,float W2,uint32 Color,float S,float E)
{
    if((S<=0 && E<=0) || W+W2<=0)return;
    const FVector Axis=FVector::CrossProduct(B-A,FVector(-CP,0,SP)).GetSafeNormal()*.5;
    const auto P=A+Axis*W,Q=A-Axis*W,R=B-Axis*W2,T=B+Axis*W2;
    Triangle(P,Q,R,Color,S,S,E); Triangle(P,R,T,Color,S,E,E);
}
void FBrush::Ring(const FVector& P,float R,float W,uint32 C,float Alpha,float From,float Span,int32 Count)
{
    if(Alpha<=.002f || R<=0 || W<=0)return;
    const double In=FMath::Max(.001f,R-W*.5f),Out=R+W*.5f;
    FVector A=P+Orbit(From,In),B=P+Orbit(From,Out);
    for(int32 I=1;I<=Count;++I)
    {
        const float X=From+Span*I/Count;
        const FVector D=P+Orbit(X,In),E=P+Orbit(X,Out);
        Triangle(A,B,D,C,Alpha,Alpha,Alpha);
        Triangle(D,B,E,C,Alpha,Alpha,Alpha);
        A=D;B=E;
    }
}
void FBrush::Disc(const FVector& P,float R,uint32 C,float Alpha,bool Face,float Aspect,int32 Count)
{
    if(Alpha<=.002f || R<.01f)return;
    const FVector Dx(0,R,0);
    const FVector Dy=Face?ScreenAxis(0,R*Aspect):FVector(R*Aspect,0,0);
    FVector A=P+Dx;
    for(int32 I=1;I<=Count;++I)
    {
        const float Angle=2*UE_PI*I/Count;
        const FVector B=P+Dx*FMath::Cos(Angle)+Dy*FMath::Sin(Angle);
        Triangle(P,A,B,C,Alpha,0,0);
        A=B;
    }
}

void FScene::GroundMarks(FView& V)
{
    const bool Plan=Phase==TEXT("prepare")||V.Panel==TEXT("formation");
    if(Plan)
    {
        const auto Hover=V.Panel.IsEmpty()?SlotAt(V.MouseX,V.MouseY,V.Selected<0):-1;
        for(int32 I=0;I<Cells.Num();++I)
        {
            const FCell& C=Cells[I];
            const bool Bench=I>=56, Mine=I>=28, Sel=Mine && I-28==V.Selected, Hot=Mine && I-28==Hover;
            const bool Reveal=Mine && V.Selected>=0;
            const uint32 Color=Sel?0xffdc88:Hot?0xa2ffed:Reveal?0x85efe0:Mine?0xc0ecdf:0xffc8ae;
            const float Opacity=(Sel||Hot)?.94f:Bench?.54f:Reveal?.58f:Mine?.31f:.17f;
            const FVector Center=FloorAt(C.X,C.Y,.65);
            const float RX=C.RX*(Bench?.98f:.965f), RY=C.RY*(Bench?1.34f:1.f);
            if(Bench || Hot || Sel || Reveal)
                Ground.Disc(Center,RX*1.17f,Hot?0xa8ffe2:Sel?0xf6b552:Bench?0x081a25:0x54bdb5,Bench?.66f:.38f,false,1.2f,12);
            const float Ax[]={0,RX,RX,0,-RX,-RX,0}, Ay[]={-RY,-.5f*RY,.5f*RY,RY,.5f*RY,-.5f*RY,-RY};
            for(int32 K=0;K<6;++K)
            {
                const auto A=FloorAt(C.X+Ax[K],C.Y+Ay[K],1.1);
                const auto B=FloorAt(C.X+Ax[K+1],C.Y+Ay[K+1],1.1);
                const float W=(Hot||Sel)?2.8f:1.35f;
                Ground.Beam(A,B,W+1.5f,W+1.5f,0x092335,Opacity*.62f,Opacity*.62f);
                Ground.Beam(A,B,W,W,Color,Opacity,Opacity);
            }
        }
    }
    for(const FBody& H:Heroes)
    {
        if(!H.Visible || H.Pose.Dead>.75f || !(Plan||Frames))continue;
        const auto Base=H.Ground()+FVector(0,0,1.42);
        const float Size=H.Size;
        const float Contact=Clamp01(1-H.Lift/120.f);
        const bool Selected=Plan?(V.Selected>=0 && H.Side==0 && V.Selected==H.Slot):Find(V.Focus)==&H;
        const uint32 C=Selected?0xffde83:H.Side?0xff735d:0x73ebc5;
        Ground.Disc(Base,Size*.66f,0x091625,.46f*Contact,false,.73f,16);
        Ground.Disc(Base,Size*.4f,0x100e1c,.73f*Contact,false,.48f,16);
        for(float Side:{-1.f,1.f})
        {
            const auto Foot=Base+FVector(FMath::Sin(H.Yaw),FMath::Cos(H.Yaw),0)*Size*.151*Side;
            Ground.Disc(Foot,Size*.202f,0x0c1121,.76f*Contact,false,1.29f,10);
        }
        if(H.Pose.Dead>=0)continue;
        const float Radius=Size*(Selected?.573f:.463f);
        Ground.Ring(Base,Radius,4.2f,0x041523,.71f,0,UE_TWO_PI,26);
        Ground.Ring(Base,Radius,Selected?3.2f:1.8f,C,.94f,0,UE_TWO_PI,26);
        if(Selected || H.Boss)
        {
            const float Spin=(Frames?V.Time:V.Clock)*1.1f;
            for(int I=0;I<3;++I)Ground.Ring(Base,Radius+5,2,0xffda85,.96f,Spin+2.0944f*I,1.4f,10);
        }
        if(!Frames && H.Changed>V.Clock-.46f)
        {
            const float A=(V.Clock-H.Changed)/.46f;
            Ground.Ring(Base,Radius*(.8f+Smooth(A)),3.f,0xffdd89,1-A);
        }
        if(H.Shield>0 && Frames)
        {
            const float A=Clamp01(H.Shield/(H.MaxHP*.28f));
            Ground.Ring(Base,Radius+4,2.4f,0x87ceff,.83f*A);
        }
    }
}

void FScene::Weather(const FView& V)
{
    if(V.Quality==0)return;
    const bool Ash=Arena==TEXT("fire"),Snow=Arena==TEXT("snow"),Stars=Arena==TEXT("night");
    const float Time=Frames>0?V.Time:V.Clock;
    const int32 Count=(Ash?57:Snow?73:Stars?30:19)*(V.Quality==2?2:1);
    const uint32 C=Snow?0xffffff:Ash?0xffbf65:Stars?0x9fefff:0xf8b452;
    for(int32 I=0;I<Count;++I)
    {
        const float Rate=Ash?.32f:Snow?.14f:Stars?.064f:.083f;
        const float Phase0=FMath::Frac(I*.618034f+Time*Rate*(.55f+.15f*(I%6)));
        const float X=FMath::Fmod(I*403.51f+Time*(Snow?57:Ash?21:33),1730.f)-65.f+FMath::Sin(I*.8f+Time*1.5f)*25;
        const float Y=(Ash||Stars?1-Phase0:Phase0)*834-28;
        const float Bright=FMath::Sin(Phase0*UE_PI)*(.53f+.26f*FMath::Sin(Time*3+I*9));
        const float R=1.8f+I%4*.61f;
        const auto P=FloorAt(X,Y)+FVector(-CP,0,SP)*(385+I%8*25);
        if(Ash||Stars)Air.Disc(P,3.2f*R,C,Bright*.34f,true,1,8);
        if(Snow||Stars)Air.Disc(P,R,C,Bright,true,1,8);
        else
        {
            const auto A=ScreenAxis(FMath::Sin(Time*4+I)*R,R*(Ash?-1.6:1.17));
            Air.Beam(P-A,P+A,R*.86f,.15f,C,Bright,Bright*.5f);
        }
    }
}
}
