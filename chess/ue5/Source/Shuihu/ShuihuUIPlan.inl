// Keep both flanks outside the playable cells, even with all twelve bonds active.
void FPage::Plan()
{
    Shade(0,0,1600,122,Ink,.88f,0,false,24);
    Key(22,20,100,48,TEXT("大厅"),TEXT("home"));
    Key(133,20,100,48,TEXT("图鉴"),TEXT("panel"),EStyle::Plain,0,-1,TEXT("heroes"));
    Frame(468,0,664,74,Brass,Dark,.94f);
    const bool bStory = Mode == TEXT("story");
    Fit(504,22,24,126,bStory ? Chapter(D.Num(TEXT("round"))) : D.Str(TEXT("label")),Gold);
    Diamond(648,37,7);
    Fit(801,22,24,248,D.Str(TEXT("title")),Paper,1);
    Diamond(950,37,7);
    Txt(1036,23,22,TEXT("备  战"),Jade,1);
    P.Rect(509,72,582,2,Gold,.7f);
    SettingsBar();

    const FRows& Active = D.List(TEXT("bonds"));
    const float Step = Active.Num() > 9 ? 30.f : 37.f;
    const float H = 58 + Step*FMath::Max(1,Active.Num());
    Frame(19,105,215,H,Brass,Dark,.91f);
    Diamond(44,131,8);
    Txt(67,119,20,TEXT("阵容羁绊"),Gold);
    P.Rect(34,151,185,1,Brass,.6f);
    if (Active.IsEmpty()) Txt(126,165,16,TEXT("上阵好汉激活羁绊"),Sky,1);
    for (int32 I = 0; I < Active.Num(); ++I)
    {
        const FRecord Bond = At(Active,I);
        const int32 Count = Bond.Num(TEXT("count"));
        const bool bActive = Bond.Num(TEXT("tier")) > 0;
        const float Y = 156+I*Step;
        const bool bOver = Hover(23,Y,207,Step);
        const uint32 Color = bActive ? Gold : Sky;
        if (bOver || bActive) P.Rect(23,Y,207,Step-1,bOver ? Teal : 0x644829,bOver ? .95f : .48f);
        Diamond(47,Y+Step*.5f,Step < 32 ? 12.f : 14.f,Color);
        Txt(47,Y+Step*.5f-10,16,Digits(Count),Color,1);
        Txt(76,Y+Step*.5f-11,18,Bond.Str(TEXT("name")),bActive ? Gold : Paper);
        for (int32 K = 2; K <= 4; ++K)
        {
            const float A = 142+(K-2)*31;
            if (Count >= K) P.Rect(A-9,Y+Step*.5f-10,19,20,Gold);
            Txt(A,Y+Step*.5f-9,15,Digits(K),Count >= K ? Ink : Sky,1,Count >= K ? 1.f : .76f);
        }
        if (bOver)
        {
            const FRecord Trait = Traits.Child(*Bond.Str(TEXT("id")));
            const FString Next = KeyAt(Trait.List(TEXT("effects")),FMath::Clamp(Count-1,0,2));
            Hint(Bond.Str(TEXT("name")) + (bActive ? TEXT("    ·    已激活") : TEXT("    ·    未激活")),Bond.Str(TEXT("desc")),
                Count < 4 ? Digits(FMath::Max(2,Count+1)) + TEXT(" 人   ") + Next : TEXT("已达到最高层级"));
        }
    }
    Hit(19,105,215,H,TEXT("noop"));
    Roster();
    Bag(false);
    Shop();
}

void FPage::Roster()
{
    const FRows& Actors = D.List(TEXT("actors"));
    const FRows& Perks = D.List(TEXT("perks"));
    FRecord Chosen;
    int32 Enemies = 0;
    for (int32 I = 0; I < Actors.Num(); ++I)
    {
        const FRecord A = At(Actors,I);
        if (A.Num(TEXT("side")) != 0) ++Enemies;
        else if (A.Num(TEXT("slot")) == V.Selected) Chosen = A;
    }
    const float X = 1357, W = 224, Y = 105;
    const bool bHero = Chosen.Object.IsValid();
    const bool bStory = Mode == TEXT("story");
    const bool bItem = D.List(TEXT("bag")).IsValidIndex(V.Item);
    Frame(X,Y,W,432,Brass,Dark,.92f);
    Hit(X,Y,W,432,TEXT("noop"));
    if (bHero)
    {
        Portrait(Chosen.Str(TEXT("id")),X+1,Y+1,W-2,139);
        Shade(X+1,Y+67,W-2,73,Ink,0,.98f);
        Txt(X+12,Y+100,24,Chosen.Str(TEXT("name")),Paper);
        Txt(X+W-12,Y+105,17,Digits(Chosen.Num(TEXT("star"))) + TEXT(" 星"),Gold,2);
        Txt(X+15,Y+150,17,Bonds(Chosen),Tier(Chosen));
        Txt(X+15,Y+183,19,Chosen.Str(TEXT("skill")),Gold);
        Body(X+15,Y+218,16,W-30,22,5,Chosen.Str(TEXT("desc")),Paper);
        const FRows& Gear = Chosen.List(TEXT("items"));
        if (Gear.IsEmpty()) Txt(X+16,Y+344,16,TEXT("未携带装备"),Sky);
        for (int32 I = 0; I < Gear.Num(); ++I)
        {
            const float A = X+15+I*45;
            const FString Id = KeyAt(Gear,I);
            const FRecord Entry = Items.Child(*Id);
            P.Image(TEXT("items/")+Id,A,Y+334,38,38);
            Edge(A,Y+334,38,38);
            if (Hover(A,Y+334,38,38)) Hint(Entry.Str(TEXT("name")),Entry.Str(TEXT("desc")));
        }
        Key(X+13,Y+383,W-26,38,TEXT("出售    +") + Digits(Chosen.Num(TEXT("price"))) + TEXT(" 金"),TEXT("sell"),EStyle::Plain,V.Selected);
    }
    else if (bStory)
    {
        const FString Scene = D.Str(TEXT("arena"));
        const FString Illustration = D.Num(TEXT("round")) == 1 ? TEXT("shop") :
            Scene == TEXT("dawn") || Scene == TEXT("snow") ? Scene : Scene == TEXT("night") ? TEXT("wharf") : TEXT("battle");
        P.Image(TEXT("story/")+Illustration,X+1,Y+1,W-2,124);
        Shade(X+1,Y+55,W-2,70,Ink,0,.9f);
        Txt(X+16,Y+89,18,Chapter(D.Num(TEXT("round"))) + TEXT("    ·    梁山夜渡"),Gold);
        Fit(X+15,Y+145,23,W-30,D.Str(TEXT("title")),Gold);
        Body(X+15,Y+190,17,W-30,27,5,D.Str(TEXT("objective")));
        P.Rect(X+15,Y+323,W-30,1,Brass,.62f);
        Txt(X+15,Y+342,17,TEXT("对方上阵"),Sky);
        Txt(X+W-15,Y+340,19,Digits(Enemies) + TEXT(" 人"),Coral,2);
        Txt(X+15,Y+386,17,TEXT("剩余生命"),Sky);
        Txt(X+W-15,Y+384,19,Fraction(D.Num(TEXT("hp")),D.Num(TEXT("maxHp"))),Jade,2);
    }
    else
    {
        const FRows& Players = D.List(TEXT("players"));
        Txt(X+18,Y+17,20,TEXT("八人会武"),Gold);
        Txt(X+W-16,Y+20,16,TEXT("生命"),Sky,2);
        for (int32 I = 0; I < Players.Num(); ++I)
        {
            const FRecord Player = At(Players,I);
            const bool bMe = Player.Num(TEXT("id")) == 0;
            const float B = Y+56+I*46;
            const int32 HP = Player.Num(TEXT("hp"));
            const uint32 Color = bMe ? Jade : Player.Flag(TEXT("foe")) ? Coral : Sky;
            if (bMe) P.Rect(X+4,B-6,W-8,44,Teal,.58f);
            Portrait(Player.Str(TEXT("avatar")),X+13,B,33,33);
            Fit(X+57,B+1,16,104,Player.Str(TEXT("name")),Color);
            Txt(X+W-14,B+1,16,Digits(HP),Color,2);
            P.Rect(X+57,B+28,150,3,Ink);
            P.Rect(X+57,B+28,150.f*FMath::Clamp(HP/70.f,0.f,1.f),3,Color,.77f);
        }
    }
    if (bHero || bItem)
    {
        Key(X,550,W,53,TEXT("取消选择"),TEXT("clear"));
    }
    else if (!Perks.IsEmpty())
    {
        Frame(X,550,W,58,Brass,Dark,.92f);
        const float Step = (W-10)/Perks.Num();
        for (int32 I = 0; I < Perks.Num(); ++I)
        {
            const FRecord Perk = D.Child(TEXT("augments")).Child(*KeyAt(Perks,I));
            const float A = X+5+Step*I;
            const bool bOver = Hover(A,550,Step,58);
            if (I) P.Rect(A,562,1,34,Brass,.6f);
            Fit(A+Step*.5f,568,17,Step-6,Perk.Str(TEXT("name")),bOver ? Paper : Gold,1);
            if (bOver) Hint(Perk.Str(TEXT("name")),Perk.Str(TEXT("desc")));
        }
        Hit(X,550,W,58,TEXT("noop"));
    }
    else if (bStory) Fit(X+W*.5f,562,18,W,TEXT("点击好汉查看招式"),Paper,1);
    Key(X,636,101,50,TEXT("撤销"),TEXT("undo"),D.Flag(TEXT("undo")) ? EStyle::Plain : EStyle::Dim);
    if (Hover(X,636,101,50) && D.Flag(TEXT("undo"))) Hint(D.Str(TEXT("undoLabel")),{});
    const bool bFull = D.Num(TEXT("fieldCount")) >= D.Num(TEXT("fieldLimit"));
    const bool bCanDeploy = !bFull && D.Num(TEXT("benchCount")) > 0;
    Key(X+111,636,W-111,50,TEXT("自动上阵"),TEXT("deploy"),bCanDeploy ? EStyle::Plain : EStyle::Dim);
    if (!bCanDeploy && Hover(X+111,636,W-111,50)) Hint(bFull ? TEXT("上阵人数已满") : TEXT("候场席暂无好汉"),{});
}

void FPage::Bag(bool bExpanded)
{
    const FRows& Gear = D.List(TEXT("bag"));
    constexpr int32 PageSize = 40;
    const int32 Pages = FMath::Max(1,(Gear.Num()+PageSize-1)/PageSize);
    const int32 Page = bExpanded ? FMath::Clamp(V.Page,0,Pages-1) : 0;
    const float X = bExpanded ? 455.f : 19.f, Y = bExpanded ? 183.f : 535.f;
    const float W = bExpanded ? 690.f : 215.f, H = bExpanded ? 534.f : 140.f;
    Frame(X,Y,W,H,Brass,Dark,bExpanded ? 1.f : .93f);
    Hit(X,Y,W,H,TEXT("noop"));
    if (bExpanded)
    {
        Mark(X,Y,W,H);
        Banner(800,Y+33,24,TEXT("随 身 装 备"));
        Key(X+W-136,Y+26,96,44,TEXT("返回"),TEXT("panel"));
        if (Pages > 1)
        {
            Key(X+137,Y+456,124,46,TEXT("上一页"),TEXT("panel"),Page == 0 ? EStyle::Dim : EStyle::Plain,Page-1,-1,TEXT("bag"));
            Txt(800,Y+466,20,Fraction(Page+1,Pages),Gold,1);
            Key(X+W-261,Y+456,124,46,TEXT("下一页"),TEXT("panel"),Page+1 == Pages ? EStyle::Dim : EStyle::Plain,Page+1,-1,TEXT("bag"));
        }
        else Txt(800,Y+465,18,TEXT("选择装备后，点击我方好汉或另一件基础装备。"),Sky,1);
    }
    else
    {
        Txt(X+14,Y+11,17,TEXT("装备   ") + Digits(Gear.Num()),Gold);
        const bool bMore = Gear.Num() > 10;
        Txt(X+W-13,Y+11,16,bMore ? TEXT("全部") : TEXT("合成表"),Hover(X+116,Y,99,40) ? Paper : Sky,2);
        Hit(X+116,Y,99,40,TEXT("panel"),0,-1,bMore ? TEXT("bag") : TEXT("items"));
        Txt(X+9,691,17,TEXT("候场席    ") + Fraction(D.Num(TEXT("benchCount")),9),Paper);
    }
    const int32 Columns = bExpanded ? 8 : 5;
    const int32 Limit = bExpanded ? PageSize : 10;
    const float Size = bExpanded ? 61.f : 34.f;
    const float StepX = bExpanded ? 78.f : 40.f, StepY = bExpanded ? 70.f : 41.f;
    const FRecord Picked = At(Gear,V.Item);
    for (int32 J = 0; J < Limit; ++J)
    {
        const int32 I = Page*PageSize+J;
        const float A = X+(bExpanded ? 41.f : 10.f)+J%Columns*StepX;
        const float B = Y+(bExpanded ? 86.f : 46.f)+J/Columns*StepY;
        if (!Gear.IsValidIndex(I))
        {
            P.Rect(A,B,Size,Size,Ink,.68f);
            Edge(A,B,Size,Size,Brass,.29f);
            continue;
        }
        const FRecord Entry = At(Gear,I);
        const FString Id = Entry.Str(TEXT("id"));
        const bool bOver = Hover(A-2,B-2,Size+4,Size+4);
        P.Image(TEXT("items/")+Id,A,B,Size,Size);
        Edge(A,B,Size,Size,V.Item == I ? Jade : bOver ? Paper : Brass);
        if (V.Item == I) Edge(A-2,B-2,Size+4,Size+4,Jade);
        if (bOver)
        {
            const FString Other = Picked.Str(TEXT("id"));
            FRecord Combined;
            if (I != V.Item && !Other.IsEmpty())
            {
                const FRows& Ids = D.List(TEXT("itemIds"));
                for (int32 K = 0; K < Ids.Num(); ++K)
                {
                    const FRecord Candidate = Items.Child(*KeyAt(Ids,K));
                    const FRows& Parts = Candidate.List(TEXT("parts"));
                    if (Parts.Num() != 2) continue;
                    const FString Left = KeyAt(Parts,0), Right = KeyAt(Parts,1);
                    if ((Id == Left && Other == Right) || (Id == Right && Other == Left))
                    {
                        Combined = Candidate;
                        break;
                    }
                }
            }
            if (Combined.Object)
                Hint(TEXT("合成    ") + Combined.Str(TEXT("name")),Combined.Str(TEXT("desc")),
                    Picked.Str(TEXT("name")) + TEXT("    +    ") + Entry.Str(TEXT("name")),TEXT("items/")+Combined.Str(TEXT("id")));
            else Hint(Entry.Str(TEXT("name")),Entry.Str(TEXT("desc")),V.Item == I ? TEXT("再次点击取消选择") : TEXT("选中后点击己方好汉进行装备"),TEXT("items/")+Id);
        }
        Hit(A-2,B-2,Size+4,Size+4,TEXT("item"),I);
    }
}

void FPage::Shop()
{
    P.Rect(0,724,1600,176,Ink,.99f);
    P.Rect(0,724,1600,2,Brass);
    Shade(0,727,1600,86,Teal,.34f,0);
    const int32 Level = D.Num(TEXT("level")), Need = D.Num(TEXT("needXp"));
    const int32 Coins = D.Num(TEXT("gold")), XP = D.Num(TEXT("xp"));
    const int32 Reroll = D.Flag(TEXT("freeReroll")) ? 0 : D.Num(TEXT("rollCost"));
    const int32 XPCost = D.Num(TEXT("xpCost"));
    const bool bCapped = Level >= D.Num(TEXT("maxLevel"),9) || Need <= 0;
    Txt(21,736,18,TEXT("等级  ") + Digits(Level),Gold);
    Txt(213,738,16,bCapped ? FString(TEXT("满级")) : Fraction(XP,Need),Sky,2);
    P.Rect(22,762,191,3,Dark);
    P.Rect(22,762,191.f*(bCapped ? 1.f : FMath::Clamp(float(XP)/Need,0.f,1.f)),3,Jade);
    Key(21,775,192,51,bCapped ? FString(TEXT("已满级")) : TEXT("购买经验    ") + Digits(XPCost) + TEXT(" 金"),TEXT("xp"),
        bCapped || Coins < XPCost ? EStyle::Dim : EStyle::Plain);
    Key(21,834,192,51,TEXT("刷新    ") + Digits(Reroll) + TEXT(" 金"),TEXT("roll"),Coins < Reroll ? EStyle::Dim : EStyle::Plain);

    const FRows& Odds = D.List(TEXT("odds"));
    for (int32 I = 0; I < FMath::Min(5,Odds.Num()); ++I)
    {
        const float A = 245+I*65;
        Diamond(A,746,4,Tiers[I+1]);
        Txt(A+11,736,16,Digits(int32(Odds[I]->AsNumber()))+TEXT("%"),Tiers[I+1]);
    }
    if (Hover(231,727,332,38)) Hint(TEXT("招募概率"),TEXT("当前等级下，商店出现一至五金好汉的概率。提升等级后，高价好汉更常见。"));
    Txt(776,731,23,Digits(Coins) + TEXT(" 金"),Gold,2);
    const FRecord Income = D.Child(TEXT("income"));
    Txt(806,735,17,TEXT("预计收入  +") + Digits(Income.Num(TEXT("total"))),Jade);
    if (Hover(710,726,260,39)) Hint(TEXT("收入"),TEXT("基础  ") + Digits(Income.Num(TEXT("base"))) + TEXT("      利息  ") + Digits(Income.Num(TEXT("interest"))) + TEXT("      连胜败  ") + Digits(Income.Num(TEXT("streak"))));
    const bool bLocked = D.Flag(TEXT("locked"));
    Key(1210,730,122,32,bLocked ? TEXT("解锁商店") : TEXT("锁定商店"),TEXT("lock"),bLocked ? EStyle::JadeSeal : EStyle::Plain,-1,-1,{},16);
    const FRows& ShopRows = D.List(TEXT("shop"));
    for (int32 I = 0; I < 5; ++I)
    {
        const FRecord Hero = At(ShopRows,I);
        const FString Id = Hero.Str(TEXT("id"));
        const int32 Owned = Hero.Num(TEXT("owned"));
        const float X = 231+I*222, W = 214, H = 118, Y = 769;
        const bool bOver = Hover(X,Y,W,H);
        if (Id.IsEmpty())
        {
            Edge(X,Y,W,H,Brass,.38f);
            Txt(X+107,Y+48,18,TEXT("已招募"),Sky,1,.65f);
            continue;
        }
        const bool bCanBuy = Hero.Flag(TEXT("canBuy"));
        const uint32 Color = Tier(Hero);
        Portrait(Id,X,Y,W,H);
        Shade(X,Y+33,W,H-33,Black,.02f,.99f,false,14);
        P.Rect(X,Y+H-43,W,43,Black,.5f);
        Txt(X+11,Y+H-35,21,Hero.Str(TEXT("name")),Paper);
        Fit(X+W-9,Y+H-31,16,111,Bonds(Hero),Color,2);
        P.Rect(X+W-63,Y,63,29,Ink,.93f);
        Txt(X+W-31,Y+4,16,Digits(Hero.Num(TEXT("cost"))) + TEXT(" 金"),Gold,1);
        if (Owned > 0)
        {
            const bool bMerge = Owned%3 == 2;
            P.Rect(X,Y,72,29,bMerge ? 0x86361C : Ink,.94f);
            Txt(X+36,Y+4,16,bMerge ? FString(TEXT("可升星")) : TEXT("已有 ") + Digits(Owned),bMerge ? Gold : Sky,1);
        }
        if (!bCanBuy) P.Rect(X,Y,W,H,Ink,.46f);
        Edge(X,Y,W,H,bOver ? Gold : Color);
        P.Rect(X,Y+H-3,W,3,bOver ? Gold : Color,.92f);
        if (bOver)
        {
            Mark(X,Y,W,H);
            HeroHint(Hero);
            if (!bCanBuy) HintTail = Coins < Hero.Num(TEXT("cost")) ? TEXT("金币不足") : TEXT("候场席已满");
        }
        Hit(X,Y,W,H,bCanBuy ? TEXT("buy") : TEXT("noop"),I);
    }

    const int32 Count = D.Num(TEXT("fieldCount")), Limit = D.Num(TEXT("fieldLimit"));
    Txt(1469,738,19,TEXT("上阵    ") + Fraction(Count,Limit),Count == Limit ? Paper : Gold,1);
    const bool bReady = Count > 0 || D.Num(TEXT("benchCount")) > 0;
    Key(1355,779,226,72,TEXT("开始战斗"),TEXT("start"),bReady ? EStyle::JadeSeal : EStyle::Dim,-1,-1,{},26);
    Fit(1468,865,16,228,V.Item >= 0 ? TEXT("选择好汉穿戴装备") :
        V.Selected >= 0 ? TEXT("点击格子移动或换位") : !bReady ? TEXT("请先招募好汉") :
        Count < Limit ? TEXT("仍有空位可上阵") : TEXT("阵容已满"),Sky,1);
}
