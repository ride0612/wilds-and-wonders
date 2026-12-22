#include "ShuihuHUD.h"
#include "ShuihuPaint.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"

namespace Shuihu
{
namespace BookUI
{
using FRows = TArray<TSharedPtr<FJsonValue>>;

// Optional sections appear only in the associated phase. Keep all view code read-only.
struct FRecord
{
    TSharedPtr<FJsonObject> Object;

    FString Str(const TCHAR* Key, const TCHAR* Default = TEXT("")) const
    {
        FString S;
        return Object && Object->TryGetStringField(Key, S) ? S : FString(Default);
    }

    int32 Num(const TCHAR* Key, int32 Default = 0) const
    {
        int32 I = 0;
        return Object && Object->TryGetNumberField(Key, I) ? I : Default;
    }

    float Real(const TCHAR* Key) const
    {
        float F = 0;
        return Object && Object->TryGetNumberField(Key, F) ? F : 0.f;
    }

    bool Flag(const TCHAR* Key) const
    {
        bool B = false;
        return Object && Object->TryGetBoolField(Key, B) && B;
    }

    FRecord Child(const TCHAR* Key) const
    {
        const TSharedPtr<FJsonObject>* Out = nullptr;
        return Object && Object->TryGetObjectField(Key, Out) ? FRecord{*Out} : FRecord{};
    }

    const FRows& List(const TCHAR* Key) const
    {
        static const FRows Empty;
        const FRows* Out = nullptr;
        return Object && Object->TryGetArrayField(Key, Out) ? *Out : Empty;
    }
};

static FRecord At(const FRows& A, int32 I)
{
    return A.IsValidIndex(I) && A[I] && A[I]->Type == EJson::Object ? FRecord{A[I]->AsObject()} : FRecord{};
}

static FString KeyAt(const FRows& A, int32 I)
{
    return A.IsValidIndex(I) && A[I] && A[I]->Type == EJson::String ? A[I]->AsString() : FString();
}

static FString Digits(int32 N) { return FString::FromInt(N); }
static FString Fraction(int32 N, int32 D) { return Digits(N) + TEXT("/") + Digits(D); }
static FString Chapter(int32 N)
{
    static const TCHAR* const Names[] = { TEXT("〇"), TEXT("一"), TEXT("二"), TEXT("三"),
        TEXT("四"), TEXT("五"), TEXT("六"), TEXT("七"), TEXT("八"), TEXT("九"),
        TEXT("十"), TEXT("十一"), TEXT("十二") };
    return TEXT("第") + (N > 0 && N <= 12 ? FString(Names[N]) : Digits(N)) + TEXT("回");
}

constexpr uint32 Ink = 0x03111D, Paper = 0xFFF3D7, Gold = 0xFFDA91, Brass = 0xAD8D56;
constexpr uint32 Sky = 0xB4CBD7, Jade = 0x7BF2D6, Coral = 0xFF9482, Teal = 0x124955;
constexpr uint32 Slate = 0x10283A, Dark = 0x091D2C, Black = 0x000914;
constexpr uint32 Tiers[] = {Sky, 0xD4E2EC, 0x78EABC, 0x7BC6FF, 0xD4A2FF, 0xFFCE67};

enum class EStyle : uint8 { Plain, JadeSeal, Vermilion, Dim };

struct FPage
{
    FPaint& P;
    const FView& V;
    FRecord D, Heroes, Items, Traits;
    FString Phase, Mode;
    bool bInteractive;
    FString HintName, HintBody, HintTail, HintIcon;

    FPage(FPaint& Paint, const TSharedPtr<FJsonObject>& Data, const FView& View)
        : P(Paint), V(View), D{Data}, Heroes(D.Child(TEXT("heroes"))), Items(D.Child(TEXT("items"))),
          Traits(D.Child(TEXT("traits"))), Phase(D.Str(TEXT("phase"))), Mode(D.Str(TEXT("mode"))),
          bInteractive(V.Panel.IsEmpty() || V.Panel == TEXT("metrics"))
    {
    }

    bool Hover(float X, float Y, float W, float H) const
    {
        return bInteractive && V.MouseX >= X && V.MouseX < X+W && V.MouseY >= Y && V.MouseY < Y+H;
    }

    void Hit(float X, float Y, float W, float H, const FString& Action, int32 N = -1, int32 M = -1, const FString& Id = {})
    {
        if (bInteractive) P.Button(X, Y, W, H, Action, N, M, Id);
    }

    void Txt(float X, float Y, float Size, const FString& S, uint32 Color = Paper, int32 Align = 0, float Alpha = 1.f)
    {
        if (!S.IsEmpty()) P.Text(X, Y, Size, S, Color, Align, Alpha);
    }

    void Fit(float X, float Y, float Size, float W, const FString& S, uint32 Color = Paper, int32 Align = 0)
    {
        const float Width = P.Width(Size, S);
        const float Scaled = Width > W ? Size * W / Width : Size;
        Txt(X, Y + (Size - Scaled) * .5f, Scaled, S, Color, Align);
    }

    // Binary search full measured runs so Chinese punctuation and Latin text share a baseline.
    int32 BreakAt(const FString& S, float Size, float W)
    {
        if (P.Width(Size, S) <= W) return S.Len();
        int32 L = 1, R = S.Len();
        while (L + 1 < R)
        {
            const int32 M = (L+R)/2;
            if (P.Width(Size, S.Left(M)) <= W) L = M;
            else R = M;
        }
        const FString Closing(TEXT("，。；！？、：）》」’”"));
        while (L > 1 && Closing.Contains(S.Mid(L, 1))) --L;
        return L;
    }

    void Body(float X, float Y, float Size, float W, float Step, int32 Lines, FString S, uint32 Color = Paper)
    {
        for (int32 I = 0; I < Lines && !S.IsEmpty(); ++I)
        {
            const int32 Count = BreakAt(S, Size, W);
            if (I + 1 == Lines && Count < S.Len())
            {
                Fit(X, Y+I*Step, Size, W, S.Left(FMath::Max(1, Count-1)) + TEXT("…"), Color);
                return;
            }
            Txt(X, Y+I*Step, Size, S.Left(Count), Color);
            S = S.RightChop(Count);
        }
    }

    void Shade(float X, float Y, float W, float H, uint32 Color, float A, float B, bool bAcross = false, int32 Steps = 16)
    {
        const float Step = (bAcross ? W : H) / Steps;
        for (int32 I = 0; I < Steps; ++I)
        {
            const float F = (I + .5f) / Steps;
            P.Rect(X + (bAcross ? I*Step : 0), Y + (bAcross ? 0 : I*Step),
                bAcross ? Step : W, bAcross ? H : Step, Color, A + (B-A)*F);
        }
    }

    void Edge(float X, float Y, float W, float H, uint32 Color = Brass, float A = 1.f)
    {
        P.Rect(X, Y, W, 1, Color, A);
        P.Rect(X, Y+H-1, W, 1, Color, A);
        P.Rect(X, Y, 1, H, Color, A);
        P.Rect(X+W-1, Y, 1, H, Color, A);
    }

    void Frame(float X, float Y, float W, float H, uint32 Color = Brass, uint32 Fill = Dark, float A = .94f)
    {
        P.Rect(X-2, Y+3, W+4, H+1, Black, .4f);
        P.Rect(X, Y, W, H, Fill, A);
        Edge(X, Y, W, H, Color, .95f);
        P.Rect(X+1, Y+1, W-2, 1, Paper, .12f);
    }

    void Diamond(float X, float Y, float R, uint32 Color = Gold, float T = 1.4f)
    {
        for (int32 Side : {-1, 1})
        {
            P.Line(X, Y-R, X+R*Side, Y, Color, 1, T);
            P.Line(X, Y+R, X+R*Side, Y, Color, 1, T);
        }
    }

    void Chev(float X, float Y, float R = 6.f, uint32 Color = Gold, float Dir = 1.f)
    {
        P.Line(X-Dir*R*.5f, Y-R, X+Dir*R*.5f, Y, Color, 1, 2);
        P.Line(X-Dir*R*.5f, Y+R, X+Dir*R*.5f, Y, Color, 1, 2);
    }

    void Banner(float X, float Y, float Size, const FString& Label, uint32 Color = Gold)
    {
        const float Half = P.Width(Size, Label)*.5f + 25;
        for (int32 Side : {-1,1})
        {
            Diamond(X+Half*Side, Y+Size*.53f, 4, Color);
            Shade(X + Half*Side - (Side < 0 ? 110 : 0), Y+Size*.53f, 110, 1, Color, Side<0 ? .05f : .9f, Side<0 ? .9f : .05f, true, 10);
        }
        Txt(X, Y, Size, Label, Color, 1);
    }

    // An open book, page tips and the central gilded star of the existing seal.
    void Crest(float X, float Y, float S)
    {
        for (int32 Side : {-1, 1})
        {
            const float K = S*Side;
            P.Line(X, Y+S*.44f, X+K*.45f, Y+S*.17f, Gold, 1, 2.f);
            P.Line(X+K*.45f, Y+S*.17f, X+K, Y+S*.09f, Gold, 1, 2.f);
            P.Line(X, Y+S*.2f, X+K*.31f, Y-S*.09f, Paper, 1, 2.f);
            P.Line(X+K*.31f, Y-S*.09f, X+K*.81f, Y-S*.2f, Paper, 1, 2.f);
            P.Line(X, Y+S*.17f, X+K*.56f, Y-S*.52f, Gold, 1, 1.6f);
            P.Line(X, Y+S*.08f, X+K*.2f, Y-S*.29f, Gold, 1, 2.f);
            P.Line(X+K*.2f, Y-S*.29f, X, Y-S*.72f, Gold, 1, 2.f);
        }
        P.Rect(X-1, Y-S*.42f, 2, S*.26f, Paper);
    }

    void Mark(float X, float Y, float W, float H)
    {
        Edge(X+5, Y+5, W-10, H-10, Brass, .5f);
        for (int32 I : {0, 1}) for (int32 J : {0, 1})
        {
            const float A = X+6+(W-13)*I, B = Y+6+(H-13)*J;
            P.Line(A, B, A+(1-2*I)*21, B, Gold, .9f, 2);
            P.Line(A, B, A, B+(1-2*J)*21, Gold, .9f, 2);
            Diamond(A+(1-2*I)*7, B+(1-2*J)*7, 4, Gold);
        }
    }

    void Key(float X, float Y, float W, float H, const FString& Label, const FString& Action,
             EStyle Style = EStyle::Plain, int32 N = -1, int32 M = -1, const FString& Id = {}, float Size = 18.f)
    {
        const bool bEnabled = Style != EStyle::Dim;
        const bool bOver = bEnabled && Hover(X,Y,W,H);
        const bool bSeal = Style == EStyle::Vermilion || Style == EStyle::JadeSeal;
        const uint32 Fill = Style == EStyle::Vermilion ? 0x862F1B : Style == EStyle::JadeSeal ? 0x10545B : Slate;
        const uint32 EdgeColor = bOver ? Paper : bSeal ? Gold : bEnabled ? Brass : 0x475765;
        Frame(X,Y,W,H,EdgeColor,Fill,bEnabled ? .97f : .72f);
        if (bSeal) Edge(X+4,Y+4,W-8,H-8,Gold,.42f);
        if (bOver || bSeal) Shade(X+1,Y+1,W-2,H-2,bSeal ? Gold : Sky,bOver ? .26f : .11f,0,false,8);
        Fit(X+W*.5f, Y+(H-Size)*.5f-1, Size, W-12, Label, !bEnabled ? 0x758793 : bOver ? Paper : bSeal ? Gold : Paper, 1);
        Hit(X,Y,W,H,bEnabled ? Action : FString(TEXT("noop")),N,M,Id);
    }

    void Tab(float X, float Y, float W, float H, const FString& Label, const FString& Id, int32 N, bool bSelected)
    {
        const bool bOver = Hover(X,Y,W,H);
        if (bSelected || bOver) P.Rect(X,Y,W,H,bSelected ? Teal : Slate,.92f);
        P.Rect(X,Y+H-2,W,2,bSelected ? Gold : Brass,bSelected || bOver ? 1.f : .45f);
        Fit(X+W*.5f,Y+(H-18)*.5f-1,18,W-10,Label,bSelected || bOver ? Gold : Sky,1);
        Hit(X,Y,W,H,TEXT("panel"),N,-1,Id);
    }

    void Hint(const FString& Name, const FString& BodyText, const FString& Tail = {}, const FString& Icon = {})
    {
        HintName = Name; HintBody = BodyText; HintTail = Tail; HintIcon = Icon;
    }

    void Tooltip()
    {
        if (HintName.IsEmpty()) return;
        const float W = HintBody.IsEmpty() ? FMath::Clamp(P.Width(22,HintName)+42,109.f,366.f) : 366.f;
        const float H = (HintBody.IsEmpty() ? 62.f : 161.f) + (HintTail.IsEmpty() ? 0.f : 36.f);
        const bool bOffer = Phase == TEXT("prepare") && V.Panel.IsEmpty() && V.MouseY >= 769 && V.MouseX >= 231 && V.MouseX <= 1333;
        const float X = bOffer ? FMath::Clamp(V.MouseX-W*.5f,243.f,1350.f-W) :
            V.MouseX + W + 34 < 1600 ? V.MouseX + 22 : V.MouseX - W - 22;
        const float Y = bOffer ? 721.f-H : FMath::Clamp(V.MouseY-H-12,16.f,884.f-H);
        Frame(X,Y,W,H,Gold,Dark,1);
        if (!HintIcon.IsEmpty())
        {
            P.Image(HintIcon,X+15,Y+12,44,44);
            Edge(X+15,Y+12,44,44);
        }
        const float Offset = HintIcon.IsEmpty() ? 19.f : 74.f;
        Fit(X+Offset,Y+20,22,W-Offset-15,HintName,Gold);
        if (!HintBody.IsEmpty()) Body(X+19,Y+62,17,W-38,23,4,HintBody);
        if (!HintTail.IsEmpty())
        {
            P.Rect(X+18,Y+H-40,W-36,1,Brass,.55f);
            Fit(X+19,Y+H-31,16,W-38,HintTail,Jade);
        }
    }

    uint32 Tier(const FRecord& Hero) const { return Tiers[FMath::Clamp(Hero.Num(TEXT("cost")),0,5)]; }

    FString Bonds(const FRecord& Hero) const
    {
        return Traits.Child(*Hero.Str(TEXT("origin"))).Str(TEXT("name")) + TEXT("  ·  ")
            + Traits.Child(*Hero.Str(TEXT("role"))).Str(TEXT("name"));
    }

    void HeroHint(const FRecord& Hero)
    {
        Hint(Hero.Str(TEXT("name")) + TEXT("  ·  ") + Hero.Str(TEXT("skill")), Hero.Str(TEXT("desc")),
            TEXT("生命 ") + Digits(Hero.Num(TEXT("hp"))) + TEXT("     攻击 ") + Digits(Hero.Num(TEXT("atk")))
                + TEXT("     射程 ") + Digits(Hero.Num(TEXT("range"))) + TEXT(" 格"));
    }

    void Portrait(const FString& Id, float X, float Y, float W, float H)
    {
        if (Id.IsEmpty()) return;
        const float U = FMath::Min(1.f, W/(H*1.5f));
        const float F = FMath::Min(1.f, H*1.5f/W);
        P.Image(TEXT("heroes/")+Id,X,Y,W,H,1,(1-U)*.5f,(1-F)*.24f,U,F);
    }

    void Draw();
    void Home();
    void SettingsBar();
    void Dialog();
    void Gallery(bool bItems);
    void Study();
    void NewGame(bool bStory);
    void Story();
    void Plan();
    void Roster();
    void Bag(bool bExpanded);
    void Shop();
    void Choices();
    void Combat();
    void Report();
    void Ending();
};

#include "ShuihuUIBook.inl"
#include "ShuihuUIPlan.inl"
#include "ShuihuUIBattle.inl"
#include "ShuihuUIStudy.inl"

void FPage::Draw()
{
    if (V.Study >= 0)
    {
        bInteractive = true;
        Study();
        return;
    }
    if (Phase == TEXT("home")) Home();
    else if (Phase == TEXT("story")) Story();
    else if (Phase == TEXT("prepare")) Plan();
    else if (Phase == TEXT("draft") || Phase == TEXT("augment")) Choices();
    else if (Phase == TEXT("combat")) Combat();
    else if (Phase == TEXT("result")) Report();
    else if (Phase == TEXT("end")) Ending();
    else
    {
        P.Rect(0,0,1600,900,Ink);
        Crest(800,387,51);
        Banner(800,474,28,TEXT("正 在 展 卷"));
    }
    if (!bInteractive)
    {
        bInteractive = true;
        Dialog();
    }
    Tooltip();
    if (!V.Toast.IsEmpty())
    {
        const float W = FMath::Clamp(P.Width(20,V.Toast)+76,228.f,900.f);
        const float Y = Phase == TEXT("prepare") ? 106.f : 798.f;
        Frame(800-W*.5f,Y,W,51,Gold,Dark,.99f);
        Fit(800,Y+14,20,W-36,V.Toast,Gold,1);
    }
}
} // namespace BookUI

void FOverlay::Draw(FPaint& P, const TSharedPtr<FJsonObject>& Data, const FView& View)
{
    BookUI::FPage(P,Data,View).Draw();
}
} // namespace Shuihu
