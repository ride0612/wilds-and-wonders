#pragma once
#include "ShuihuPaint.h"
#include "ShuihuWire.h"
#include "Fonts/SlateFontInfo.h"
class AShuihuTable;
class UCanvas;
class FSlateFontMeasure;

namespace Shuihu
{
FLinearColor Ink(uint32 RGB,float A=1);
class FPageCanvas final: public FPaint
{
    AShuihuTable& H;
    UCanvas& Canvas;
    FSlateFontInfo Font;
    TSharedPtr<FSlateFontMeasure> Measure;
    TArray<FZone>& Zones;
    float OuterW,OuterH;
    void Face(float Size);
public:
    float S,Left,Top;
    FPageCanvas(AShuihuTable& Owner,UCanvas& Surface,TArray<FZone>& InZones);
    void Rect(float X,float Y,float W,float Height,uint32 RGB,float Alpha=1) override;
    void Line(float X,float Y,float U,float V,uint32 RGB,float Alpha=1,float Thickness=1) override;
    void Text(float X,float Y,float Size,const FString& Label,uint32 RGB,int Align=0,float Alpha=1) override;
    float Width(float Size,const FString& Label) override;
    void Image(const FString& Key,float X,float Y,float W,float Height,float A=1,float U=0,float V=0,float UL=1,float VL=1) override;
    void Button(float X,float Y,float W,float Height,const FString& Action,int32 N=-1,int32 M=-1,const FString& Id=TEXT("")) override;
    void Mask();
    void Capture(UTexture* Source,float X,float Y,float W,float H) override;
};
}
