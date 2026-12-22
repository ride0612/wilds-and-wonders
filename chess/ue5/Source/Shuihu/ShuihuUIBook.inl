// Library, story scenes and the reference book. All hot regions are in the same space as the art.
void FPage::SettingsBar()
{
    const float X = 1420, Y = 24;
    for (int32 I = 0; I < 3; ++I)
    {
        const bool bOver = Hover(X+I*54,Y,44,44);
        const float A = X + I*54 + 22, B = Y+22;
        const uint32 C = bOver ? Paper : Gold;
        Frame(A-22,B-22,44,44,bOver ? Gold : Brass,bOver ? Teal : Dark,.89f);
        if (I == 0)
        {
            P.Line(A-10,B-3,A-10,B+3,C,1,3);
            P.Line(A-9,B-3,A-2,B-9,C,1,2);
            P.Line(A-9,B+3,A-2,B+9,C,1,2);
            P.Line(A-2,B-9,A-2,B+9,C,1,2);
            if (V.Muted)
            {
                P.Line(A+3,B-4,A+11,B+4,Coral,1,2);
                P.Line(A+3,B+4,A+11,B-4,Coral,1,2);
            }
            else
            {
                Chev(A+4,B,4,C);
                Chev(A+9,B,8,C);
            }
        }
        else if (I == 1)
        {
            for (int32 H : {-1,1}) for (int32 K : {-1,1})
            {
                const float Corner = V.Fullscreen ? 4.f : 10.f;
                const float Tip = 14.f-Corner;
                P.Line(A+H*Corner,B+K*Corner,A+H*Corner,B+K*Tip,C,1,2);
                P.Line(A+H*Corner,B+K*Corner,A+H*Tip,B+K*Corner,C,1,2);
            }
        }
        else
        {
            for (int32 J = -1; J <= 1; ++J)
            {
                const float Offset = J == 0 ? 4.f : -4.f;
                P.Rect(A-10,B+J*8-1,20,2,C);
                P.Rect(A+Offset-2,B+J*8-3,4,6,C);
            }
        }
        Hit(A-22,B-22,44,44,I == 0 ? TEXT("mute") : I == 1 ? TEXT("fullscreen") : TEXT("panel"),0,-1,I == 2 ? TEXT("settings") : TEXT(""));
        if (bOver) Hint(I == 0 ? (V.Muted ? TEXT("开启声音    M") : TEXT("静音    M")) :
            I == 1 ? (V.Fullscreen ? TEXT("退出全屏    F11") : TEXT("全屏    F11")) : TEXT("设置"),{});
    }
}

void FPage::Home()
{
    P.Image(TEXT("library"),0,0,1600,900);
    Shade(0,0,850,900,Ink,.87f,0,true,64);
    Shade(0,682,1600,218,Ink,0,.8f,false,32);
    Shade(1120,0,480,115,Ink,.35f,0);
    // Sparse gold dust near the edges leaves the illustrated faces unobscured.
    for (int32 I = 0; I < 18; ++I)
    {
        const float PhaseTime = FMath::Fmod(.07f*V.Clock + I*.382f,1.f);
        const float A = I%2 ? 10.f+(I*271)%514 : 1100.f+(I*137)%471;
        const float B = I%2 ? 887-PhaseTime*588 : 854-PhaseTime*351;
        const float Shine = FMath::Sin(PhaseTime*3.14159f);
        const float Size = 1+I%3;
        P.Rect(A-1,B-1,Size+2,Size+2,Gold,Shine*.09f);
        P.Rect(A,B,Size,Size,Gold,Shine*.77f);
    }
    Crest(301,99,43);
    P.Image(TEXT("title"),57,132,490,163);
    Banner(302,302,34,TEXT("水  浒  卷"));
    for (int32 I = 0; I < 3; ++I)
    {
        const float X = 106, Y = 389 + I*104, W = 390, H = 88;
        const bool bStory = I == 0, bTheatre = I == 2;
        const FString Id = bStory ? TEXT("story") : TEXT("solo");
        const bool bSave = !bTheatre && D.Child(TEXT("saves")).Flag(*Id);
        const FRecord Save = D.Child(TEXT("saveInfo")).Child(*Id);
        const bool bOver = Hover(X,Y,W,H);
        const bool bRestart = bSave && Hover(X+W-79,Y+16,65,H-32);
        const uint32 Accent = bOver ? Paper : Gold;
        Frame(X,Y,W,H,bOver || bStory ? Gold : Brass,bStory ? 0x742917 : 0x0A1F2C,.95f);
        Shade(X+1,Y+1,W-2,H-2,bStory ? 0xE55D26 : 0x287685,bOver ? .76f : .48f,.08f,true,24);
        Edge(X+4,Y+4,W-8,H-8,bOver ? Paper : Gold,.45f);
        const float A = X+47, B = Y+44;
        Diamond(A,B,24,Accent);
        if (bStory)
        {
            P.Line(A-11,B+11,A+10,B-10,Accent,1,2);
            P.Line(A-5,B+3,A-4,B-5,Accent,1,3);
            P.Line(A-4,B-5,A+9,B-10,Accent,1,3);
            P.Line(A+9,B-10,A+4,B+2,Accent,1,3);
            P.Line(A+4,B+2,A-5,B+4,Accent,1,3);
        }
        else if (bTheatre)
        {
            P.Line(A-5,B-10,A-5,B+10,Accent,1,2);
            P.Line(A-5,B-10,A+10,B,Accent,1,2);
            P.Line(A-5,B+10,A+10,B,Accent,1,2);
        }
        else
        {
            for (int32 Sign : {-1, 1})
            {
                P.Line(A-10*Sign,B-10,A+10*Sign,B+10,Accent,1,3);
                P.Line(A+2*Sign,B+10,A+10*Sign,B+2,Accent,1,2);
            }
        }
        Txt(X+88,Y+14,26,bStory ? TEXT("梁山夜渡") : bTheatre ? TEXT("演武场") : TEXT("八人会武"),Paper);
        FString Sub = bStory ? TEXT("第一章    ·    单人剧情") : bTheatre ? TEXT("九对九    ·    三对三") : TEXT("单人对阵七位电脑棋手");
        if (bSave) Sub = (bStory ? TEXT("续读    ·    ") : TEXT("继续    ·    ")) + Chapter(Save.Num(TEXT("round")));
        Txt(X+89,Y+51,16,Sub,bStory ? Gold : Sky);
        if (!bSave) Chev(X+W-(bOver ? 31.f : 36.f),B,8,Accent);
        Hit(X,Y,bSave ? W-79 : W,H,bSave ? TEXT("load") : TEXT("panel"),bStory && !bSave ? 1 : 0,-1,
            bSave ? Id : FString(bStory ? TEXT("newStory") : bTheatre ? TEXT("theatre") : TEXT("newSolo")));
        if (bSave)
        {
            P.Rect(X+W-79,Y+23,1,42,Brass,.85f);
            Txt(X+W-45,Y+34,18,TEXT("重开"),bRestart ? Paper : Gold,1);
            Hit(X+W-79,Y,79,H,TEXT("panel"),bStory ? 1 : 0,-1,bStory ? TEXT("newStory") : TEXT("newSolo"));
        }
    }

    Tab(128,730,153,50,TEXT("好汉图鉴"),TEXT("heroes"),0,false);
    Diamond(302,754,4);
    Tab(322,730,153,50,TEXT("玩法指引"),TEXT("guide"),0,false);
    SettingsBar();
}

void FPage::NewGame(bool bStory)
{
    const bool bSave = D.Child(TEXT("saves")).Flag(bStory ? TEXT("story") : TEXT("solo"));
    Frame(340,122,920,656,Brass,Dark,1);
    Mark(340,122,920,656);
    Banner(800,bStory ? 154.f : 171.f,34,bStory ? TEXT("梁 山 夜 渡") : TEXT("八 人 会 武"));
    Txt(800,bStory ? 205.f : 229.f,20,bStory ? TEXT("合上账本的那一夜，旧书里传来了敲门声。") : TEXT("以一席之地，与七位电脑棋手争夺头名。"),Sky,1);
    const int32 Difficulty = FMath::Clamp(V.Page,0,2);
    const int32 Count = bStory ? 2 : 3;
    for (int32 I = 0; I < Count; ++I)
    {
        const float W = bStory ? 286.f : 248.f;
        const float X = 800 - (Count*(W+20)-20)*.5f + I*(W+20), Y = bStory ? 250.f : 287.f;
        const bool bOver = Hover(X,Y,W,312);
        Frame(X,Y,W,312,bOver ? Paper : Brass,bOver ? Teal : Slate,1);
        if (bStory)
        {
            P.Image(TEXT("story/shop"),X+1,Y+1,W-2,244,1,.33f,.1f,.48f,.73f);
            P.Rect(X+1,Y+1,W-2,244,Ink,.57f);
            P.Image(I == 0 ? TEXT("story/male") : TEXT("story/female"),X+29,Y+4,228,241,1,0,0,1,.845f);
            Shade(X+1,Y+173,W-2,72,Ink,0,.84f);
            Txt(X+W*.5f,Y+262,23,I == 0 ? TEXT("以他的身份入卷") : TEXT("以她的身份入卷"),bOver ? Paper : Gold,1);
        }
        else
        {
            Portrait(I == 0 ? TEXT("moon") : I == 1 ? TEXT("wolf") : TEXT("ash"),X+1,Y+1,W-2,192);
            Shade(X+1,Y+95,W-2,98,Ink,0,.95f);
            Txt(X+W*.5f,Y+208,27,I == 0 ? TEXT("入门") : I == 1 ? TEXT("普通") : TEXT("困难"),Gold,1);
            Txt(X+W*.5f,Y+260,17,I == 0 ? TEXT("熟悉布阵与招募") : I == 1 ? TEXT("与群雄一较高下") : TEXT("迎战更强的阵容"),Sky,1);
        }
        if (bOver) Mark(X,Y,W,312);
        Hit(X,Y,W,312,TEXT("new"),bStory ? Difficulty : I,bStory ? I : 0,bStory ? TEXT("story") : TEXT("solo"));
    }
    if (bStory)
    {
        Txt(553,594,18,TEXT("难度"),Gold);
        for (int32 I = 0; I < 3; ++I)
        {
            Tab(655+I*137,582,130,45,I == 0 ? TEXT("入门") : I == 1 ? TEXT("普通") : TEXT("困难"),TEXT("newStory"),I,Difficulty == I);
        }
    }
    Txt(800,bStory ? 649.f : 630.f,18,bSave ? TEXT("选定后将替换该模式的旧进度。") :
        bStory ? TEXT("选择一位旧书店店员，开始第一回。") : TEXT("选定难度后开始对局。"),bSave ? Coral : Sky,1);
    Key(714,690,172,48,TEXT("返回大厅"),TEXT("panel"));
}

void FPage::Gallery(bool bItems)
{
    const FRows& Ids = D.List(bItems ? TEXT("itemIds") : TEXT("heroIds"));
    Frame(106,60,1388,780,Gold,Dark,1);
    Mark(106,60,1388,780);
    Crest(170,126,29);
    Tab(226,94,139,50,TEXT("好汉图鉴"),TEXT("heroes"),0,!bItems);
    Tab(374,94,139,50,TEXT("装备合成"),TEXT("items"),0,bItems);
    Key(1346,94,104,46,TEXT("返回"),TEXT("panel"));
    int32 Selected = FMath::Clamp(V.Page,0,FMath::Max(0,Ids.Num()-1));
    constexpr int32 Columns = 6;
    for (int32 I = 0; I < Ids.Num(); ++I)
    {
        const float W = 131, H = bItems ? 115.f : 143.f;
        const float X = 151+(I%Columns)*140, Y = 177+(I/Columns)*(H+10);
        const FString Id = KeyAt(Ids,I);
        const FRecord Entry = (bItems ? Items : Heroes).Child(*Id);
        const bool bOver = Hover(X,Y,W,H);
        // A hero stays pinned while the pointer travels from the grid to the 3D button.
        if (bItems && bOver) Selected = I;
        const uint32 Color = bItems ? Sky : Tier(Entry);
        P.Rect(X,Y,W,H,I == V.Page || bOver ? Teal : Slate);
        if (bItems) P.Image(TEXT("items/")+Id,X+32,Y+9,67,67);
        else
        {
            Portrait(Id,X+1,Y+1,W-2,H-43);
            P.Rect(X+1,Y+1,29,26,Ink,.9f);
            Txt(X+15,Y+4,16,Digits(Entry.Num(TEXT("cost"))),Color,1);
        }
        Txt(X+W*.5f,Y+H-31,18,Entry.Str(TEXT("name")),I == V.Page || bOver ? Gold : Paper,1);
        Edge(X,Y,W,H,I == V.Page || bOver ? Gold : Color,I == V.Page || bOver ? 1.f : .45f);
        Hit(X,Y,W,H,TEXT("panel"),I,-1,bItems ? TEXT("items") : TEXT("heroes"));
    }
    const FString Id = KeyAt(Ids,Selected);
    const FRecord Entry = (bItems ? Items : Heroes).Child(*Id);
    const float X = 1023, W = 427;
    Frame(X,177,W,601,Brass,Slate);
    if (bItems)
    {
        P.Image(TEXT("items/")+Id,X+128,212,171,171);
        Edge(X+128,212,171,171);
        Txt(X+W*.5f,408,28,Entry.Str(TEXT("name")),Gold,1);
        Body(X+27,464,19,W-54,30,4,Entry.Str(TEXT("desc")));
        const FRows& Parts = Entry.List(TEXT("parts"));
        P.Rect(X+26,598,W-52,1,Brass,.7f);
        Txt(X+W*.5f,622,19,Parts.Num() == 2 ? TEXT("合成配方") : TEXT("基础装备"),Gold,1);
        if (Parts.Num() == 2)
        {
            for (int32 I = 0; I < 2; ++I)
            {
                const float A = X+W*.5f+(I ? 86 : -86);
                const FString Part = KeyAt(Parts,I);
                P.Image(TEXT("items/")+Part,A-27,663,54,54);
                Txt(A,729,17,Items.Child(*Part).Str(TEXT("name")),Paper,1);
            }
            Txt(X+W*.5f,676,24,TEXT("+"),Gold,1);
        }
        else Body(X+27,674,19,W-54,30,2,TEXT("在备战时依次点选背包里的两件基础装备，即可合成。"),Sky);
    }
    else
    {
        Portrait(Id,X+1,178,W-2,269);
        Shade(X+1,330,W-2,117,Ink,.01f,1);
        Txt(X+25,372,18,Entry.Str(TEXT("title")),Gold);
        Txt(X+24,400,33,Entry.Str(TEXT("name")));
        Txt(X+W-25,408,20,Bonds(Entry),Tier(Entry),2);
        Txt(X+25,476,18,TEXT("生命 ") + Digits(Entry.Num(TEXT("hp"))),Sky);
        Txt(X+168,476,18,TEXT("攻击 ") + Digits(Entry.Num(TEXT("atk"))),Sky);
        Txt(X+300,476,18,TEXT("射程 ") + Digits(Entry.Num(TEXT("range"))),Sky);
        P.Rect(X+25,518,W-50,1,Brass,.8f);
        Txt(X+25,537,24,Entry.Str(TEXT("skill")),Gold);
        Body(X+25,578,19,W-50,27,4,Entry.Str(TEXT("desc")));
        Key(X+24,698,W-48,56,TEXT("观摩招式"),TEXT("study"),EStyle::JadeSeal,Selected,-1,{},22);
    }
}

void FPage::Dialog()
{
    if (V.Panel == TEXT("formation"))
    {
        Hit(0,0,1600,900,TEXT("noop"));
        P.Rect(0,728,1600,172,Ink,.98f);
        Key(675,777,250,62,Phase == TEXT("draft") ? TEXT("返回选将") : TEXT("返回奇策"),TEXT("panel"),EStyle::JadeSeal);
        return;
    }
    P.Rect(0,0,1600,900,Black,.76f);
    Hit(0,0,1600,900,TEXT("noop"));
    const FString& Id = V.Panel;
    if (Id == TEXT("newStory") || Id == TEXT("newSolo")) NewGame(Id == TEXT("newStory"));
    else if (Id == TEXT("heroes") || Id == TEXT("items")) Gallery(Id == TEXT("items"));
    else if (Id == TEXT("bag")) Bag(true);
    else if (Id == TEXT("history"))
    {
        // Display only the lines unlocked on this branch. Reading never dispatches a story action.
        const FRecord Scene = D.Child(TEXT("story"));
        const FRows& Lines = Scene.List(TEXT("history"));
        constexpr int32 PerPage = 5;
        const int32 Pages = FMath::Max(1,(Lines.Num()+PerPage-1)/PerPage);
        const int32 Page = FMath::Clamp(V.Page,0,Pages-1);
        Frame(268,88,1064,724,Gold,Dark,1);
        Mark(268,88,1064,724);
        Banner(800,133,28,TEXT("回顾    ·    ") + Scene.Str(TEXT("title")));
        for (int32 I = 0; I < PerPage; ++I)
        {
            const FRecord Row = At(Lines,Page*PerPage+I);
            if (!Row.Object) break;
            const float Y = 207+I*98;
            Fit(331,Y+4,20,106,Row.Str(TEXT("name")),Gold);
            Body(468,Y+3,19,778,27,3,Row.Str(TEXT("text")));
            P.Rect(329,Y+84,942,1,Brass,.45f);
        }
        Key(333,725,122,47,TEXT("上一页"),TEXT("panel"),Page == 0 ? EStyle::Dim : EStyle::Plain,Page-1,-1,TEXT("history"));
        Txt(521,736,19,Fraction(Page+1,Pages),Gold,1);
        Key(587,725,122,47,TEXT("下一页"),TEXT("panel"),Page+1 == Pages ? EStyle::Dim : EStyle::Plain,Page+1,-1,TEXT("history"));
        Key(1070,725,196,47,TEXT("返回剧情"),TEXT("panel"),EStyle::JadeSeal);
    }
    else if (Id == TEXT("theatre"))
    {
        Frame(333,175,934,550,Gold,Dark);
        Mark(333,175,934,550);
        Banner(800,222,35,TEXT("演 武 场"));
        for (int32 I = 0; I < 2; ++I)
        {
            const float X = 394+I*420;
            const bool bOver = Hover(X,307,392,270);
            Frame(X,307,392,270,bOver ? Paper : Brass,bOver ? Teal : Slate);
            Portrait(I ? TEXT("wolf") : TEXT("ember"),X+1,308,390,194);
            Shade(X+1,388,390,114,Ink,.01f,.98f);
            Txt(X+196,521,24,I ? TEXT("夜渡交锋    ·    三对三") : TEXT("火照连营    ·    九对九"),Gold,1);
            if (bOver) Mark(X,307,392,270);
            Hit(X,307,392,270,TEXT("exhibit"),I ? 3 : 9);
        }
        Key(714,626,172,48,TEXT("返回大厅"),TEXT("panel"));
    }
    else if (Id == TEXT("guide"))
    {
        Frame(358,117,884,666,Gold,Dark,1);
        Mark(358,117,884,666);
        Banner(800,163,33,TEXT("玩 法 指 引"));
        static const TCHAR* const Titles[] = { TEXT("招募"), TEXT("布阵"), TEXT("羁绊"), TEXT("装备"), TEXT("交战") };
        static const TCHAR* const Lines[] = {
            TEXT("点击下方好汉招募。同名、同星的三名好汉会自动合为更高一星。"),
            TEXT("先点好汉，再点格子。近战守前排，远程居后。购买经验可提升等级，增加上阵名额。"),
            TEXT("上阵不同好汉，凑齐相同的阵营或职业。悬停左栏可查看加成。"),
            TEXT("点击背包里的装备，再选我方好汉。连续选择两件基础装备可以合成。"),
            TEXT("好汉自动交战。按 C 切换施法特写，流畅画质下特写关闭。暂停可对比双方伤害，战后可回看击败记录。")
        };
        for (int32 I = 0; I < 5; ++I)
        {
            const float Y = 236+I*87;
            Diamond(434,Y+15,10);
            Txt(467,Y+2,22,Titles[I],Gold);
            Body(558,Y,19,617,30,2,Lines[I]);
            P.Rect(423,Y+68,752,1,Brass,.4f);
        }
        Key(715,686,170,49,TEXT("返回"),TEXT("panel"));
    }
    else
    {
        Frame(306,112,988,676,Gold,Dark,1);
        Mark(306,112,988,676);
        Banner(800,158,32,TEXT("设  置"));
        const FString Quality = V.Quality == 0 ? TEXT("流畅") : V.Quality == 1 ? TEXT("标准") : TEXT("精细");
        Txt(378,242,21,TEXT("声音与画面"),Gold);
        P.Rect(378,282,365,1,Brass,.65f);
        for (int32 I = 0; I < 3; ++I)
        {
            const float Y = 301+I*70;
            Txt(378,Y+14,19,I == 0 ? TEXT("声音    M") : I == 1 ? TEXT("显示    F11") : TEXT("画面质量"),Paper);
            const FString Value = I == 0 ? FString(V.Muted ? TEXT("静音") : TEXT("开启")) :
                I == 1 ? FString(V.Fullscreen ? TEXT("全屏") : TEXT("窗口")) : Quality;
            Key(544,Y,199,53,Value,I == 0 ? TEXT("mute") : I == 1 ? TEXT("fullscreen") : TEXT("quality"));
        }
        const bool bCanShow = V.Quality != 0;
        const bool bShowing = bCanShow && V.Cameo;
        Txt(378,525,19,TEXT("施法特写    C"),Paper);
        Key(544,511,199,53,bShowing ? TEXT("已开启") : TEXT("已关闭"),TEXT("cameo"),
            !bCanShow ? EStyle::Dim : bShowing ? EStyle::JadeSeal : EStyle::Plain);
        Txt(378,582,17,bCanShow ? TEXT("好汉施法时可近看出招动作") : TEXT("切到标准或精细画质即可使用特写"),bCanShow ? Sky : Gold);
        Txt(378,614,17,TEXT("右键或 Esc 关闭设置"),Sky);
        P.Rect(793,238,1,388,Brass,.65f);
        Txt(847,242,21,TEXT("备战"),Gold);
        P.Rect(847,282,375,1,Brass,.65f);
        Txt(847,303,18,TEXT("1 至 5    招募对应好汉"));
        Txt(847,343,18,TEXT("D    刷新          F    购买经验"));
        Txt(847,383,18,TEXT("E    出售选中好汉          Z    撤销"));
        Txt(847,423,18,TEXT("空格或 Enter    开始战斗"));
        Txt(847,480,21,TEXT("战斗"),Gold);
        P.Rect(847,518,375,1,Brass,.65f);
        Txt(847,538,18,TEXT("空格    暂停或继续          Tab    倍速"));
        Txt(847,575,18,TEXT("F    跟拍       C    施法特写       滚轮    缩放"));
        Txt(847,612,18,TEXT("点好汉锁定    右键解除    方向键跳转"));
        P.Rect(377,667,846,1,Brass,.62f);
        if (Phase == TEXT("home")) Key(378,696,185,52,TEXT("退出游戏"),TEXT("quit"));
        Key(1037,696,185,52,TEXT("返回"),TEXT("panel"),EStyle::JadeSeal);
    }
}

void FPage::Story()
{
    const FRecord StoryLine = D.Child(TEXT("story"));
    const FString Bg = StoryLine.Str(TEXT("bg"),TEXT("shop"));
    const FString EndingArt = StoryLine.Str(TEXT("epilogue"));
    const FString Person = StoryLine.Str(TEXT("person"));
    const FString Location = StoryLine.Str(TEXT("location"));
    const FRows& Options = StoryLine.List(TEXT("options"));
    const bool bChoice = Options.Num() > 0;
    P.Image(EndingArt.IsEmpty() ? TEXT("story/")+Bg : TEXT("epilogue/")+EndingArt,0,0,1600,900);
    if (!bChoice && !Person.IsEmpty() && Person != TEXT("n") && EndingArt.IsEmpty())
    {
        const bool bModern = Person == TEXT("male") || Person == TEXT("female") || Person == TEXT("lan") || Person == TEXT("qing");
        const bool bLeft = StoryLine.Str(TEXT("speaker")) == TEXT("me");
        Shade(bLeft ? 0 : 760,0,840,900,Ink,bLeft ? .44f : 0.f,bLeft ? 0.f : .44f,true,24);
        P.Image((bModern ? TEXT("story/") : TEXT("speakers/"))+Person,bLeft ? 132.f : 877.f,91,576,720);
    }
    Shade(0,0,1600,176,Ink,.89f,0,false,32);
    if (bChoice)
    {
        P.Rect(0,0,1600,900,Ink,.7f);
        const float Top = 410-Options.Num()*54;
        Banner(800,Top-72,20,TEXT("折 页 抉 择"));
        Fit(800,Top-16,36,988,StoryLine.Str(TEXT("text")),Gold,1);
        for (int32 I = 0; I < Options.Num(); ++I)
        {
            const FRecord Option = At(Options,I);
            const float X = 388, Y = Top+90+I*107, W = 824, H = 90;
            const FString Reward = Option.Str(TEXT("reward"));
            const bool bOver = Hover(X,Y,W,H);
            Frame(X,Y,W,H,bOver ? Paper : Brass,bOver ? Teal : Dark);
            Edge(X+5,Y+5,W-10,H-10,Gold,.27f);
            Diamond(X+44,Y+45,17);
            Txt(X+44,Y+34,18,Digits(I+1),Gold,1);
            Fit(X+87,Y+31,23,Reward.IsEmpty() ? 650.f : 450.f,Option.Str(TEXT("text")));
            if (!Reward.IsEmpty())
            {
                P.Rect(X+554,Y+17,1,56,Brass,.5f);
                P.Image(TEXT("items/")+Reward,X+581,Y+20,50,50);
                Txt(X+649,Y+19,19,Option.Str(TEXT("rewardName")),Gold);
                Fit(X+649,Y+49,16,117,Items.Child(*Reward).Str(TEXT("desc")),Sky);
            }
            Chev(X+W-35,Y+45);
            Hit(X,Y,W,H,TEXT("answer"),I);
        }
    }
    else
    {
        Hit(0,90,1600,810,TEXT("line"));
        Shade(0,484,1600,169,Ink,0,.98f,false,36);
        P.Rect(0,653,1600,247,Ink,.98f);
        const bool bNarrator = Person == TEXT("n") || Person.IsEmpty();
        const FString Label = bNarrator ? Location : StoryLine.Str(TEXT("name"));
        const float NameWidth = P.Width(22,Label) + 86;
        P.Rect(0,639,1600,1,Brass,.65f);
        P.Rect(158,611,NameWidth,56,Teal);
        P.Rect(158,611,3,56,Gold);
        Diamond(188,639,8);
        Txt(212,625,22,Label,Gold);
        if (!bNarrator) Txt(178+NameWidth,629,18,Location,Sky);
        Body(174,693,26,1252,40,3,StoryLine.Str(TEXT("text")));
        const int32 Count = FMath::Max(1,StoryLine.Num(TEXT("total")));
        const int32 Position = StoryLine.Num(TEXT("index"))+1;
        P.Rect(0,897,1600.f*Position/Count,3,Gold,.9f);
        Txt(176,840,17,Fraction(Position,Count),Sky);
        Key(282,823,139,50,TEXT("跳过本段"),TEXT("skip"));
        Txt(1384,834,21,Position < Count ? TEXT("下一句") : TEXT("继续"),Hover(1220,810,244,75) ? Paper : Gold,2);
        Chev(1416+3*FMath::Sin(3.5f*V.Clock),847,8,Gold);
    }
    const int32 Read = StoryLine.List(TEXT("history")).Num();
    if (Read > 0) Key(1277,24,117,44,TEXT("回顾"),TEXT("panel"),EStyle::Plain,(Read-1)/5,-1,TEXT("history"));
    Key(33,24,106,46,TEXT("大厅"),TEXT("home"));
    Txt(166,19,16,TEXT("水浒卷    /    梁山夜渡"),Gold);
    Fit(165,47,26,780,Chapter(D.Num(TEXT("round"))) + TEXT("    ") + StoryLine.Str(TEXT("title")));
    SettingsBar();
}
