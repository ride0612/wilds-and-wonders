#include "ShuihuCanvas.h"
#include "Shuihu.h"
#include "Engine/Canvas.h"
#include "Engine/Font.h"
#include "Engine/Texture2D.h"
#include "CanvasItem.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "Rendering/SlateRenderer.h"
#include "ImageUtils.h"

UTexture2D* AShuihuTable::Artwork(const FString& Key)
{
    if(auto* Found=Pictures.Find(Key))return Found->Get();
    if(Key.Contains(TEXT(".."))||Key.IsEmpty())return nullptr;
    if(Key.StartsWith(TEXT("turns/")))
    {
        for(auto It=Pictures.CreateIterator();It;++It)
            if(It.Key().StartsWith(TEXT("turns/")))It.RemoveCurrent();
    }
    auto* Tex=FImageUtils::ImportFileAsTexture2D(FPaths::ProjectContentDir()/TEXT("Folio/Art")/(Key+TEXT(".png")));
    if(!Tex)UE_LOG(LogTemp,Warning,TEXT("Missing Folio picture %s"),*Key);
    if(Tex)
    {
        Tex->Filter=TF_Bilinear;
        Tex->RefreshSamplerStates();
    }
    Pictures.Add(Key,Tex);
    return Tex;
}

namespace Shuihu
{
FLinearColor Ink(uint32 RGB,float A)
{
    FLinearColor C=FLinearColor::FromSRGBColor(FColor((RGB>>16)&255,(RGB>>8)&255,RGB&255));
    C.A=FMath::Clamp(A,0.f,1.f);
    return C;
}

FPageCanvas::FPageCanvas(AShuihuTable& Owner,UCanvas& Surface,TArray<FZone>& InZones)
    :H(Owner),Canvas(Surface),Font(Owner.ScriptFont.Get(),18,TEXT("Regular")),Zones(InZones)
{
    Measure=FSlateApplication::Get().GetRenderer()->GetFontMeasureService();
    OuterW=Canvas.SizeX; OuterH=Canvas.SizeY;
    S=FMath::Max(.01f,FMath::Min(OuterW/1600.f,OuterH/900.f));
    Left=(OuterW-1600*S)*.5f; Top=(OuterH-900*S)*.5f;
    Zones.Reset();
}

void FPageCanvas::Face(float Size)
{
    Font.Size=FMath::Max(5,FMath::RoundToInt(Size*S*.69f));
}
void FPageCanvas::Rect(float X,float Y,float W,float Height,uint32 RGB,float Alpha)
{
    if(Alpha>0 && W>0 && Height>0)H.DrawRect(Ink(RGB,Alpha),Left+X*S,Top+Y*S,W*S,Height*S);
}
void FPageCanvas::Line(float X,float Y,float U,float V,uint32 RGB,float Alpha,float Thickness)
{
    if(Alpha>0)H.DrawLine(Left+X*S,Top+Y*S,Left+U*S,Top+V*S,Ink(RGB,Alpha),FMath::Max(.66f,Thickness*S));
}
float FPageCanvas::Width(float Size,const FString& Label)
{
    Face(Size);
    return Measure->Measure(Label,Font).X/S;
}
void FPageCanvas::Text(float X,float Y,float Size,const FString& Label,uint32 RGB,int Align,float Alpha)
{
    if(Label.IsEmpty() || Alpha<=0)return;
    Face(Size);
    const auto Extent=Measure->Measure(Label,Font);
    const FVector2D Point(FMath::RoundToDouble(Left+X*S-Extent.X*.5*Align),
        FMath::RoundToDouble(Top+(Y+Size*.51f)*S-Extent.Y*.5f));
    FCanvasTextItem Item(Point,FText::FromString(Label),Font,Ink(RGB,Alpha));
    Item.EnableShadow(Ink(0x061018,Alpha*.65f),FVector2D(0,FMath::Max(1.f,S)));
    Canvas.DrawItem(Item);
}
void FPageCanvas::Image(const FString& Key,float X,float Y,float W,float Height,float A,float U,float V,float UL,float VL)
{
    if(A<=0 || W<=0 || Height<=0)return;
    if(auto* Tex=H.Artwork(Key))
        H.DrawTexture(Tex,Left+X*S,Top+Y*S,W*S,Height*S,U,V,UL,VL,FLinearColor(1,1,1,A),BLEND_Translucent);
}
void FPageCanvas::Button(float X,float Y,float W,float Height,const FString& Action,int32 N,int32 M,const FString& Id)
{
    auto& Zone=Zones.AddDefaulted_GetRef();
    Zone.X=X;Zone.Y=Y;Zone.W=W;Zone.H=Height;
    Zone.Action=Action; Zone.N=N; Zone.M=M; Zone.Id=Id;
}
void FPageCanvas::Capture(UTexture* Source,float X,float Y,float W,float Height)
{
    if(Source)H.DrawTexture(Source,Left+X*S,Top+Y*S,W*S,Height*S,0,0,1,1,FLinearColor::White,BLEND_Opaque);
}
void FPageCanvas::Mask()
{
    const auto Black=Ink(0x061018);
    if(Left>.25f)
    {
        H.DrawRect(Black,0,0,Left,OuterH);
        H.DrawRect(Black,OuterW-Left,0,Left,OuterH);
    }
    if(Top>.25f)
    {
        H.DrawRect(Black,0,0,OuterW,Top);
        H.DrawRect(Black,0,OuterH-Top,OuterW,Top);
    }
}
}
