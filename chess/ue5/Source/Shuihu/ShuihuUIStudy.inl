// The stage is rendered by the same UE scene and rig as a match. The central
// space is intentionally free of hit regions so dragging can turn the model.
void FPage::Study()
{
    const FRows& Ids = D.List(TEXT("heroIds"));
    const int32 Count = Ids.Num();
    const int32 Index = FMath::Clamp(V.Study,0,FMath::Max(0,Count-1));
    const FString Id = KeyAt(Ids,Index);
    const FRecord Hero = Heroes.Child(*Id);
    const int32 Pose = FMath::Clamp(V.Pose,0,5);
    const bool bAttack = Pose == 2 || Pose == 3;
    const bool bHasArt = !bAttack && V.StudyArtRatio > 0.f;
    const bool bArt = bHasArt && V.StudyArt;
    const bool bTriptych = !bArt && Pose == 4;
    const uint32 Color = Tier(Hero);

    Shade(0,0,1600,127,Ink,.98f,0,false,24);
    P.Rect(0,0,1600,83,Dark,.94f);
    P.Rect(0,82,1600,1,Brass,.85f);
    Key(28,17,143,49,TEXT("返回图鉴"),TEXT("study"),EStyle::Plain,-1);
    Crest(225,43,27);
    Txt(270,29,20,TEXT("水浒卷"),Gold);
    Banner(656,22,31,Hero.Str(TEXT("title")) + TEXT("    ·    ") + Hero.Str(TEXT("name")));
    if (Count > 1)
    {
        Key(1098,17,128,49,TEXT("上一位"),TEXT("study"),EStyle::Plain,(Index+Count-1)%Count);
        Txt(1335,29,20,Fraction(Index+1,Count),Gold,1);
        Key(1443,17,128,49,TEXT("下一位"),TEXT("study"),EStyle::Plain,(Index+1)%Count);
    }

    constexpr float X = 1098, Y = 106, W = 473, H = 604;
    if (bArt)
    {
        // Cover the live stage, including the margins of narrower sheets.
        P.Rect(0,83,1600,653,Ink);
        Shade(0,83,1600,653,Teal,.41f,.08f,true,24);
    }
    Frame(X,Y,W,H,Brass,Dark,.97f);
    Hit(X,Y,W,H,TEXT("noop"));
    bool bMagnified = false;
    if (bArt)
    {
        const FString Source = TEXT("turns/") + Id;
        const float ArtW = FMath::Min(1032.f,600.f*V.StudyArtRatio);
        const float ArtH = ArtW/V.StudyArtRatio;
        const float LeftEdge = (X-ArtW)*.5f, TopEdge = Y+(H-ArtH)*.5f;
        Frame(LeftEdge-7,TopEdge-7,ArtW+14,ArtH+14,Brass,Dark,1.f);
        P.Image(Source,LeftEdge,TopEdge,ArtW,ArtH);
        bMagnified = Hover(LeftEdge,TopEdge,ArtW,ArtH);
        if (bMagnified)
        {
            // Crop directly from the full-resolution sheet. The lens uses the
            // portrait slot only, leaving both the drawing and stats readable.
            constexpr float Magnification = 2.5f;
            const float LensW = (W-2)/Magnification, LensH = 246/Magnification;
            const float U = FMath::Clamp(V.MouseX-LeftEdge-LensW*.5f,0.f,ArtW-LensW);
            const float V0 = FMath::Clamp(V.MouseY-TopEdge-LensH*.5f,0.f,ArtH-LensH);
            P.Image(Source,X+1,Y+1,W-2,246,1.f,U/ArtW,V0/ArtH,LensW/ArtW,LensH/ArtH);
            Edge(LeftEdge+U,TopEdge+V0,LensW,LensH,Ink,.9f);
            Edge(LeftEdge+U+1,TopEdge+V0+1,LensW-2,LensH-2,Gold);
        }
    }
    if (!bMagnified)
    {
        Portrait(Id,X+1,Y+1,W-2,247);
        Shade(X+1,Y+96,W-2,153,Ink,.01f,1,false,24);
        P.Rect(X+18,Y+17,146,35,Ink,.9f);
        Edge(X+18,Y+17,146,35,Brass);
        Txt(X+91,Y+24,17,TEXT("梁山第 ") + Digits(Hero.Num(TEXT("seat"))) + TEXT(" 席"),Gold,1);
        Txt(X+25,Y+181,37,Hero.Str(TEXT("name")),Paper);
        Txt(X+W-25,Y+196,20,Bonds(Hero),Color,2);
    }
    P.Rect(X+1,Y+247,W-2,2,Color,.8f);

    const TCHAR* const Stats[] = {TEXT("生命"), TEXT("攻击"), TEXT("护甲"), TEXT("射程")};
    const TCHAR* const Fields[] = {TEXT("hp"),TEXT("atk"),TEXT("armor"),TEXT("range")};
    for (int32 I = 0; I < 4; ++I)
    {
        const float A = X+26+(I+.5f)*105;
        if (I > 0) P.Rect(A-53,Y+268,1,55,Brass,.42f);
        Txt(A,Y+265,16,Stats[I],Sky,1);
        Txt(A,Y+293,23,Digits(Hero.Num(Fields[I])),Paper,1);
    }
    P.Rect(X+26,Y+345,W-52,1,Brass,.66f);
    Diamond(X+42,Y+388,10,Color);
    Txt(X+68,Y+371,26,Hero.Str(TEXT("skill")),Gold);
    Fit(X+W-25,Y+379,17,157,TEXT("法力  ") + Fraction(Hero.Num(TEXT("startMana")),Hero.Num(TEXT("mana"))),Sky,2);
    Body(X+29,Y+427,20,W-58,31,4,Hero.Str(TEXT("desc")));
    P.Rect(X+26,Y+547,W-52,1,Brass,.52f);
    Txt(X+28,Y+563,18,TEXT("一星属性"),Sky);
    Txt(X+W-28,Y+563,18,TEXT("招募    ") + Digits(Hero.Num(TEXT("cost"))) + TEXT(" 金"),Color,2);

    if (bTriptych)
    {
        for (int32 I = 0; I < 3; ++I)
        {
            const float A = 307+I*283;
            Frame(A-54,622,108,42,Brass,Dark,.94f);
            Txt(A,631,19,I == 0 ? TEXT("正 面") : I == 1 ? TEXT("侧 面") : TEXT("背 面"),Gold,1);
        }
    }

    if (!bArt) Shade(0,690,1600,46,Ink,0,.95f);
    P.Rect(0,736,1600,164,Dark,.99f);
    P.Rect(0,736,1600,2,Brass);
    Shade(0,738,1600,93,Teal,.37f,0);
    const TCHAR* const Poses[] = {TEXT("待机"),TEXT("行走"),TEXT("普攻"),TEXT("绝技"),TEXT("三视同屏"),TEXT("面部近观")};
    const TCHAR* const Angles[] = {TEXT("正面"),TEXT("侧面"),TEXT("背面"),TEXT("环绕")};
    // The recovery at the end of an attack is part of the loop.
    constexpr float Rest = 6.2831853f/2.64f;
    constexpr float Periods[] = {Rest,.72f,1.40f,1.80f,Rest,Rest};
    const float Period = Periods[Pose];
    const float Cursor = FMath::Fmod(FMath::Max(0.f,V.StudyTime),Period);
    const float Progress = Cursor/Period;
    const float Row = bAttack ? 752 : 769;
    for (int32 I = 0; I < 6; ++I)
    {
        const float A = 29+I*116;
        Key(A,Row,106,54,Poses[I],TEXT("pose"),!bArt && Pose == I ? EStyle::JadeSeal : EStyle::Plain,I,-1,{},19);
        if (Pose == I && !bAttack && !bArt) P.Rect(A+5,Row+49,96*Progress,3,Jade);
    }
    P.Rect(739,Row,1,54,Brass,.73f);
    if (bHasArt)
    {
        Key(543,836,172,46,bArt ? TEXT("看模型") : TEXT("造型稿"),TEXT("studyArt"),
            bArt ? EStyle::JadeSeal : EStyle::Plain,-1,-1,{},19);
    }
    if (bArt)
    {
        Diamond(784,Row+27,8,Gold);
        Txt(807,Row+13,21,TEXT("原稿细节"),Gold);
        Txt(949,Row+15,18,TEXT("在图中移动鼠标，右侧放大 2.5 倍"),Paper);
        Txt(31,849,17,TEXT("左右方向键    切换好汉"),Sky);
        Txt(775,849,17,TEXT("选择动作可切回实机模型"),Sky);
        return;
    }
    for (int32 I = 0; I < 4; ++I)
    {
        const EStyle Style = bTriptych ? EStyle::Dim : V.Angle == I ? EStyle::JadeSeal : EStyle::Plain;
        Key(775+I*140,Row,128,54,Angles[I],TEXT("angle"),Style,I,-1,{},19);
    }
    Key(1378,Row,192,54,V.Still ? TEXT("继续动作") : TEXT("暂停动作"),TEXT("still"),
        V.Still ? EStyle::JadeSeal : EStyle::Vermilion,-1,-1,{},20);
    if (!bAttack)
    {
        Txt(31,849,17,TEXT("左右方向键    切换好汉"),Sky);
        Txt(1051,849,17,bTriptych ? TEXT("三视同屏时固定角度") :
            FString::Printf(TEXT("拖动旋转    滚轮缩放 %d%%    中键复位"),FMath::RoundToInt(V.StudyZoom*100.f)),Sky,1);
        Txt(1474,849,17,TEXT("空格    暂停或继续"),Sky,1);
        return;
    }

    // Match StudyPhase's wind-up boundary, independent of playback speed.
    constexpr float Left = 116, Span = 768, Mid = 860;
    const float Beat = Pose == 2 ? .96f*(4.f/7.f) : 1.32f*(7.f/12.f);
    const float Strike = Left+Span*Beat/Period;
    const float Needle = Left+Span*Progress;
    const bool bPointing = Hover(Left,838,Span,46);
    const float Point = FMath::Abs(V.MouseX-Strike) <= 5 ? Beat :
        FMath::Clamp((V.MouseX-Left)/Span,0.f,1.f)*Period;
    const int32 Marks = FMath::RoundToInt(Period*60);
    Txt(30,818,16,TEXT("拖动定位"),Sky);
    Txt(Strike,818,17,FString::Printf(TEXT("出招  %.3f 秒"),Beat),Gold,1);
    Txt(Left+Span,818,16,bPointing ? FString::Printf(TEXT("定位  %.3f 秒"),Point) : TEXT("按逗号或句号逐帧查看"),
        bPointing ? Jade : Sky,2);
    Txt(Left-16,847,19,FString::Printf(TEXT("%.3f"),Cursor),Paper,2);
    Txt(Left+Span+16,847,19,FString::Printf(TEXT("%.2f 秒"),Period),Sky);
    P.Rect(Left,Mid-2,Span,4,0x446071);
    P.Rect(Left,Mid-2,Span*Progress,4,Jade);
    for (int32 K=0; K<=Marks; K+=3)
    {
        const bool bMajor = (K%12) == 0;
        P.Rect(Left+Span*K/Marks,Mid+5,1.5f,bMajor ? 9 : 4,Sky,bMajor ? .86f : .47f);
    }
    if (bPointing) P.Rect(Left+Span*Point/Period-1,Mid-10,2,20,Sky,.92f);
    P.Rect(Needle-2,Mid-13,4,26,Paper);
    P.Rect(Strike-1,Mid-20,2,14,Gold,.73f);
    Diamond(Strike,Mid,8,Ink,5);
    Diamond(Strike,Mid,8,Gold,2.5f);
    P.Rect(Strike-2,Mid-2,4,4,Gold);
    Hit(Left,838,Span,46,TEXT("studyseek"),FMath::RoundToInt(Point*1000));
    P.Rect(994,831,1,52,Brass,.73f);
    Key(1018,832,124,50,TEXT("上一帧"),TEXT("studystep"),EStyle::Plain,-1,-1,{},18);
    Key(1152,832,124,50,TEXT("下一帧"),TEXT("studystep"),EStyle::Plain,1,-1,{},18);
    Key(1312,832,124,50,TEXT("半速"),TEXT("studyspeed"),V.StudySpeed < 1.f ? EStyle::JadeSeal : EStyle::Plain,50,-1,{},18);
    Key(1446,832,124,50,TEXT("常速"),TEXT("studyspeed"),V.StudySpeed >= 1.f ? EStyle::JadeSeal : EStyle::Plain,100,-1,{},18);
}
