// Interludes, battle transport and the after-action report.
void FPage::Choices()
{
    if (V.Panel == TEXT("formation")) return;
    const bool bPerk = Phase == TEXT("augment");
    const FRows& Entries = D.List(TEXT("choices"));
    P.Rect(0,0,1600,900,Ink,.82f);
    Hit(0,0,1600,900,TEXT("noop"));
    Key(28,24,108,46,TEXT("大厅"),TEXT("home"));
    SettingsBar();
    Banner(800,62,38,bPerk ? TEXT("择 一 奇 策") : TEXT("聚 义 选 将"));
    Txt(800,129,19,bPerk ? TEXT("选择一项强化。每张奇策都可以免费更换一次。") : TEXT("选择一名好汉，连同随身装备一起入阵。"),Paper,1);
    for (int32 I = 0; I < Entries.Num(); ++I)
    {
        const FRecord Entry = At(Entries,I);
        const int32 Columns = bPerk ? 3 : 5;
        const int32 Count = FMath::Min(Columns,Entries.Num()-(I/Columns)*Columns);
        const float W = bPerk ? 322.f : 227.f, Gap = bPerk ? 35.f : 19.f;
        const float X = 800-(Count*(W+Gap)-Gap)*.5f+I%Columns*(W+Gap);
        const float Y = bPerk ? 237.f : 192.f+(I/Columns)*278;
        const float Mid = X+W*.5f;
        const FString Id = Entry.Str(TEXT("id"));
        if (bPerk)
        {
            const bool bOver = Hover(X,Y,W,348);
            const bool bUsed = Entry.Flag(TEXT("rerolled"));
            const uint32 Accent = I == 0 ? Jade : I == 1 ? Gold : 0xA4CEFB;
            Frame(X,Y,W,428,bOver ? Paper : Brass,bOver ? Teal : Dark);
            Mark(X,Y,W,428);
            Shade(X+8,Y+10,W-16,189,Accent,.13f,0);
            Diamond(Mid,Y+82,43,Accent);
            Diamond(Mid,Y+82,37,Accent);
            Crest(Mid,Y+84,24);
            Txt(Mid,Y+154,28,Entry.Str(TEXT("name")),Accent,1);
            Body(X+35,Y+211,19,W-70,28,4,Entry.Str(TEXT("desc")));
            Txt(Mid,Y+302,19,TEXT("选取此策"),bOver ? Paper : Gold,1);
            Hit(X,Y,W,348,TEXT("pick"),I);
            Key(X+53,Y+352,W-106,48,bUsed ? TEXT("已更换") : TEXT("免费更换"),TEXT("reroll"),
                bUsed ? EStyle::Dim : EStyle::Plain,I);
        }
        else
        {
            const FRecord Hero = Heroes.Child(*Id);
            const FString ItemId = Entry.Str(TEXT("item"));
            const FRecord Gift = Items.Child(*ItemId);
            const bool bOver = Hover(X,Y,W,257);
            const uint32 Color = Tier(Hero);
            Frame(X,Y,W,257,bOver ? Gold : Color,bOver ? Teal : Dark);
            Portrait(Id,X+1,Y+1,W-2,127);
            Shade(X+1,Y+65,W-2,63,Ink,.01f,.91f);
            P.Rect(X+1,Y+1,61,31,Ink,.91f);
            Txt(X+31,Y+6,17,Digits(Hero.Num(TEXT("cost"))) + TEXT(" 金"),Gold,1);
            Txt(Mid,Y+132,23,Entry.Str(TEXT("name")),Color,1);
            Txt(Mid,Y+166,17,Bonds(Hero),Paper,1);
            P.Rect(X+18,Y+196,W-36,1,Brass,.55f);
            P.Image(TEXT("items/")+ItemId,X+48,Y+207,38,38);
            Txt(X+99,Y+216,17,Gift.Str(TEXT("name")),Gold);
            if (bOver)
            {
                Mark(X,Y,W,257);
                if (V.MouseY > Y+196) Hint(Gift.Str(TEXT("name")),Gift.Str(TEXT("desc")),{},TEXT("items/")+ItemId);
                else HeroHint(Hero);
            }
            Hit(X,Y,W,257,TEXT("pick"),I);
        }
    }
    Key(593,773,192,52,TEXT("查看棋盘"),TEXT("panel"),EStyle::Plain,0,-1,TEXT("formation"));
    Key(815,773,192,52,TEXT("查阅图鉴"),TEXT("panel"),EStyle::Plain,0,-1,TEXT("heroes"));
}

static FString Seconds(float Value)
{
    return FString::Printf(TEXT("%.2f"),Value);
}

static FString HitLine(const FRecord& Strike, const FRows* Simultaneous = nullptr)
{
    const FString Skill = Strike.Str(TEXT("skill"));
    FString Targets = Strike.Str(TEXT("target"));
    // Group only identical sources, ticks and causes. The report keeps each
    // victim separate so its final damage and absorption remain inspectable.
    if (Simultaneous && !Skill.IsEmpty())
    {
        const FString Source = Strike.Str(TEXT("from"));
        int32 Count = 0;
        for (int32 I = 0; !Source.IsEmpty() && I < Simultaneous->Num(); ++I)
        {
            const FRecord Other = At(*Simultaneous,I);
            if (Other.Real(TEXT("time")) != Strike.Real(TEXT("time")) || Other.Str(TEXT("from")) != Source ||
                Other.Str(TEXT("skill")) != Skill) continue;
            ++Count;
            if (Count == 1) Targets = Other.Str(TEXT("target"));
            if (Count == 2) Targets += TEXT("、") + Other.Str(TEXT("target"));
        }
        if (Count > 2) Targets = FString::FromInt(Count) + TEXT(" 人");
    }
    return Strike.Str(TEXT("hero")) + TEXT("    ·    ") + Skill + TEXT("    击败    ") + Targets;
}

// Read only the events already visible on screen. Rewinding, replacing the tape,
// or opening another PIE world invalidates the cursor without holding the replay alive.
struct FMeter
{
    struct FLine
    {
        FString Uid, Id, Name;
        int32 Side, Order, Damage = 0;
    };
    TWeakPtr<FJsonObject> Source;
    TArray<FLine> Rows;
    int32 Cursor = 0;
    float Last = -1.f;

    void Sample(const FRecord& Battle, const FRows& Actors, float Time)
    {
        if (Last > Time || Source.Pin().Get() != Battle.Object.Get())
        {
            Source = Battle.Object;
            Rows.Reset();
            Cursor = 0;
            Last = -1;
            for (int32 I = 0; I < Actors.Num(); ++I)
            {
                const FRecord A = At(Actors,I);
                Rows.Add(FLine{A.Str(TEXT("uid")),A.Str(TEXT("id")),A.Str(TEXT("name")),A.Num(TEXT("side")),I,0});
            }
        }
        if (Last == Time) return;
        Last = Time;
        const FRows& Events = Battle.List(TEXT("events"));
        bool bChanged = false;
        while (Cursor < Events.Num())
        {
            const FRecord Event = At(Events,Cursor);
            if (Event.Real(TEXT("t")) > Time) break;
            ++Cursor;
            if (Event.Str(TEXT("type")) != TEXT("damage")) continue;
            const FString Id = Event.Str(TEXT("source"));
            for (FLine& Row : Rows)
            {
                if (Row.Uid != Id) continue;
                Row.Damage += Event.Num(TEXT("amount"));
                bChanged = true;
                break;
            }
        }
        if (bChanged) Rows.Sort([](const FLine& A, const FLine& B)
        {
            return A.Damage != B.Damage ? A.Damage > B.Damage : A.Order < B.Order;
        });
    }
};

void FPage::Combat()
{
    const FRecord Battle = D.Child(TEXT("battle"));
    const FRows& Kills = Battle.List(TEXT("kills"));
    const FRows& Actors = D.List(TEXT("actors"));
    const bool bDemo = Mode == TEXT("theatre");
    const float Duration = FMath::Max(.01f,V.Duration);
    const float Now = FMath::Clamp(V.Time,0.f,Duration);
    int32 Living[2] = {0,0};
    for (int32 I = 0; I < Actors.Num(); ++I) ++Living[At(Actors,I).Num(TEXT("side")) == 0 ? 0 : 1];
    FRecord Last;
    for (int32 I = 0; I < Kills.Num(); ++I)
    {
        const FRecord Strike = At(Kills,I);
        if (Strike.Real(TEXT("time")) > Now) break;
        Last = Strike;
        --Living[Strike.Num(TEXT("side")) == 0 ? 1 : 0];
    }
    Shade(0,0,1600,103,Ink,.9f,0,false,20);
    Frame(0,0,1600,77,Brass,Dark,.94f);
    Key(22,15,109,47,TEXT("大厅"),TEXT("home"));
    Fit(162,24,22,301,bDemo ? TEXT("演武场    ·    ") + D.Str(TEXT("title")) : D.Str(TEXT("label")) + TEXT("    ") + D.Str(TEXT("title")),Gold);
    Txt(800,23,23,V.Paused ? TEXT("已暂停") : D.Flag(TEXT("review")) ? TEXT("回放") : TEXT("交战"),Gold,1);
    for (int32 Side : {-1,1})
    {
        const uint32 Color = Side < 0 ? Jade : Coral;
        Diamond(800+Side*111,38,23,Color);
        Txt(800+Side*111,24,23,Digits(FMath::Max(0,Living[Side < 0 ? 0 : 1])),Color,1);
        Txt(800+Side*180,26,20,Side < 0 ? TEXT("我方") : TEXT("敌方"),Color,1);
    }
    if (V.Paused || Hover(576,7,418,61))
    {
        static FMeter Meter;
        Meter.Sample(Battle,Actors,Now);
        const int32 MaxDamage = Meter.Rows.IsEmpty() ? 1 : FMath::Max(1,Meter.Rows[0].Damage);
        for (int32 Side = 0; Side < 2; ++Side)
        {
            const float A = Side ? 1363.f : 19.f;
            const uint32 Color = Side ? Coral : Jade;
            int32 Count = 0;
            for (const FMeter::FLine& Row : Meter.Rows) if (Row.Side == Side) ++Count;
            Frame(A,106,218,58+Count*49,Brass,Dark,.92f);
            Txt(A+109,120,19,Side ? TEXT("敌方伤害") : TEXT("我方伤害"),Color,1);
            P.Rect(A+13,148,192,1,Brass,.55f);
            int32 Index = 0;
            for (const FMeter::FLine& Row : Meter.Rows)
            {
                if (Row.Side != Side) continue;
                const float B = 157+49*Index++;
                Portrait(Row.Id,A+13,B,39,36);
                Edge(A+13,B,39,36);
                Txt(A+64,B+1,16,Row.Name,Paper);
                Txt(A+202,B+1,16,Digits(Row.Damage),Color,2);
                P.Rect(A+64,B+28,138,4,0x324350);
                P.Rect(A+64,B+28,138.f*Row.Damage/MaxDamage,4,Color);
            }
        }
    }
    const TCHAR* Quality = V.Quality == 0 ? TEXT("流畅") : V.Quality == 1 ? TEXT("标准") : TEXT("精细");
    Key(1017,15,102,47,FString(TEXT("画质 ")) + Quality,TEXT("quality"));
    if (Hover(1017,15,102,47)) Hint(TEXT("切换画面质量"),{});
    if (bDemo)
    {
        const bool bCrowd = Actors.Num() > 6;
        Key(1132,15,135,47,bCrowd ? TEXT("切至三对三") : TEXT("切至九对九"),TEXT("exhibit"),EStyle::Plain,bCrowd ? 3 : 9);
    }
    Key(1283,15,130,47,V.Muted ? TEXT("开启声音") : TEXT("静音"),TEXT("mute"));
    Key(1428,15,151,47,TEXT("查看战报"),TEXT("finish"));

    Shade(0,704,1600,106,Ink,0,.9f,false,18);
    if (Last.Object && (V.Paused || Now-Last.Real(TEXT("time")) < 2.6f))
    {
        const uint32 Color = Last.Num(TEXT("side")) ? Coral : Jade;
        Frame(549,734,502,48,Brass,Dark,.89f);
        Fit(800,747,19,470,HitLine(Last,&Kills),Color,1);
    }
    P.Rect(0,810,1600,90,Dark,.99f);
    P.Rect(0,810,1600,1,Brass);
    Key(21,830,104,49,V.Paused ? TEXT("继续") : TEXT("暂停"),TEXT("pause"),EStyle::JadeSeal);
    Key(137,830,113,49,FString::Printf(TEXT("%g 倍速"),V.Speed),TEXT("speed"));
    const bool Locked=Actors.IsValidIndex(V.Focus);
    Key(262,830,115,49,Locked ? TEXT("解除锁定") : V.Follow ? TEXT("已跟拍") : TEXT("跟拍"),TEXT("follow"),
        Locked || V.Follow ? EStyle::JadeSeal : EStyle::Plain);
    if (Hover(262,830,115,49)) Hint(Locked ? TEXT("解除锁定") : TEXT("跟拍战局"),
        Locked ? TEXT("右键或点击空地也可返回全局") : TEXT("点选好汉可锁定镜头，滚轮调整距离"));
    Txt(459,842,19,Seconds(Now),Paper,2);
    if (Hover(388,831,85,48)) Hint(TEXT("逐帧查看"),TEXT("按逗号或句号暂停并前后移动一帧"));
    Txt(1316,842,19,Seconds(Duration) + TEXT(" 秒"),Sky);
    const float X = BattleTrack::Left, W = BattleTrack::Width, Y = BattleTrack::Y;
    const float Progress = Now/Duration;
    const float Point = BattleTrack::Fraction(V.MouseX);
    P.Rect(X,Y-2,W,4,0x3C5162);
    P.Rect(X,Y-2,W*Progress,4,Gold);
    Hit(X-4,Y-22,W+8,44,TEXT("scrub"));
    if (Hover(X,Y-22,W,44))
    {
        P.Rect(X+W*Point,Y-14,1,28,Sky,.75f);
        Hint(Seconds(Point*Duration) + TEXT(" 秒    ·    跳至此处"),{});
    }
    for (int32 I = 0; I < Kills.Num(); ++I)
    {
        const FRecord Strike = At(Kills,I);
        const float T = Strike.Real(TEXT("time")), A = X+W*FMath::Clamp(T/Duration,0.f,1.f);
        const uint32 Color = Strike.Num(TEXT("side")) ? Coral : Jade;
        P.Rect(A-5,Y-5,10,10,Dark);
        Diamond(A,Y,5,Color,2);
        const int32 Moment = FMath::RoundToInt(T*1000);
        Hit(A-6,Y-16,12,32,TEXT("seek"),FMath::Max(0,Moment-1350),Moment,TEXT("cue"));
        if (Hover(A-6,Y-16,12,32)) Hint(Seconds(T) + TEXT(" 秒    ·    击败回看"),HitLine(Strike,&Kills));
    }
    P.Rect(X+W*Progress-3,Y-12,6,24,Paper);
    const float Highlight = D.Real(TEXT("highlight"));
    Key(1428,830,151,49,bDemo && Highlight > 0 ? TEXT("名场面") : TEXT("从头播放"),TEXT("seek"),
        EStyle::Plain,bDemo && Highlight > 0 ? FMath::RoundToInt(Highlight*1000) : 0);
}

// The in-place toolbar stores side, measure and selected defeat in one page index.
void FPage::Report()
{
    const FRecord R = D.Child(TEXT("result"));
    const FRows& Stats = R.List(TEXT("stats"));
    const FRows& Kills = R.List(TEXT("kills"));
    const FRows& Loot = R.List(TEXT("loot"));
    const bool bStory = Mode == TEXT("story"), bDemo = Mode == TEXT("theatre");
    const bool bWin = R.Flag(TEXT("win")), bDraw = R.Flag(TEXT("draw"));
    const int32 Page = V.Panel == TEXT("metrics") ? FMath::Max(0,V.Page) : 0;
    const int32 Side = (Page/5)%2, Metric = Page%5;
    const int32 Kill = FMath::Clamp(Page/10,0,FMath::Max(0,Kills.Num()-1));
    const uint32 Accent = bWin || bDraw ? Gold : Coral;
    const TCHAR* const Labels[] = {TEXT("伤害"), TEXT("承伤"), TEXT("治疗"), TEXT("护盾"), TEXT("击败")};
    const TCHAR* const Fields[] = {TEXT("damage"),TEXT("taken"),TEXT("heal"),TEXT("shield"),TEXT("kills")};
    const TCHAR* Field = Fields[Metric];
    P.Rect(0,0,1600,900,Black,.72f);
    Hit(0,0,1600,900,TEXT("noop"));
    Frame(223,69,1154,762,Gold,Dark,.99f);
    Mark(223,69,1154,762);
    Shade(234,78,1132,169,Teal,.51f,0);
    Banner(800,111,43,bDraw ? TEXT("平   局") : bWin ? TEXT("战   胜") : TEXT("惜   败"),Accent);
    Fit(800,177,19,760,(bDemo ? D.Str(TEXT("title")) : D.Str(TEXT("label"))+TEXT("    ·    ")+D.Str(TEXT("opponent"))) +
        TEXT("    ·    ") + Seconds(R.Real(TEXT("time"))) + TEXT(" 秒"),Paper,1);
    P.Rect(269,218,1062,1,Brass,.8f);

    const float Left = 285;
    if (bDemo)
    {
        Portrait(D.Str(TEXT("arena")) == TEXT("fire") ? TEXT("ember") : TEXT("wolf"),Left,255,304,154);
        Shade(Left,329,304,80,Ink,.01f,.91f);
        Txt(Left+16,367,21,TEXT("演武场"),Gold);
        Txt(Left,432,25,D.Str(TEXT("title")),Paper);
        Txt(Left,484,19,TEXT("击败记录    ") + Digits(Kills.Num()) + TEXT(" 次"),Sky);
        Body(Left,536,17,308,26,3,TEXT("选择下方的击败记录，可回到交锋前一刻。"),Sky);
    }
    else
    {
        Txt(Left,254,21,TEXT("本回合收获"),Gold);
        Txt(Left,305,25,TEXT("+") + Digits(R.Num(TEXT("income"))) + TEXT(" 金"),Gold);
        Txt(Left+135,308,20,TEXT("+") + Digits(R.Num(TEXT("xp"))) + TEXT(" 经验"),Jade);
        for (int32 I = 0; I < FMath::Min(6,Loot.Num()); ++I)
        {
            const float A = Left+I*50;
            const FString Id = KeyAt(Loot,I);
            const FRecord Entry = Items.Child(*Id);
            P.Image(TEXT("items/")+Id,A,357,43,43);
            Edge(A,357,43,43);
            if (Hover(A,357,43,43)) Hint(Entry.Str(TEXT("name")),Entry.Str(TEXT("desc")));
        }
        P.Rect(Left,424,301,1,Brass,.58f);
        Txt(Left,447,18,TEXT("剩余生命"),Sky);
        Txt(Left+302,443,23,Digits(D.Num(TEXT("hp"))),Jade,2);
        Txt(Left,494,21,bStory ? D.Str(TEXT("title")) : TEXT("会武战绩"),Gold);
        const FString Summary = bStory ? (bWin ? D.Str(TEXT("objective")) : FString(TEXT("重整阵容后，敌军战力会降低。"))) :
            Digits(D.Num(TEXT("wins"))) + TEXT(" 胜    ") + Digits(D.Num(TEXT("losses"))) + TEXT(" 负");
        Body(Left,536,17,303,26,3,Summary,Sky);
    }

    P.Rect(619,239,1,379,Brass,.65f);
    for (int32 I = 0; I < 2; ++I)
        Tab(648+I*91,234,86,39,I ? TEXT("敌方") : TEXT("我方"),TEXT("metrics"),Kill*10+I*5+Metric,I == Side);
    for (int32 I = 0; I < 5; ++I)
        Tab(868+I*92,234,87,39,Labels[I],TEXT("metrics"),Kill*10+Side*5+I,I == Metric);
    TArray<FRecord> Rows;
    for (int32 I = 0; I < Stats.Num(); ++I)
    {
        const FRecord Row = At(Stats,I);
        if (Row.Num(TEXT("side")) == Side) Rows.Add(Row);
    }
    Rows.Sort([Field](const FRecord& L, const FRecord& B){ return L.Num(Field) > B.Num(Field); });
    const int32 Top = Rows.IsEmpty() ? 1 : FMath::Max(1,Rows[0].Num(Field));
    const float Step = Rows.Num() > 7 ? 37.f : 45.f;
    for (int32 I = 0; I < Rows.Num(); ++I)
    {
        const FRecord& Row = Rows[I];
        const float Y = 288+I*Step;
        const uint32 Color = Side == 0 ? Jade : Coral;
        const int32 Amount = Row.Num(Field);
        if (Hover(642,Y,689,Step))
        {
            P.Rect(642,Y,689,Step,Slate,.9f);
            Hint(Row.Str(TEXT("name")),TEXT("出招 ") + Digits(Row.Num(TEXT("casts"))) + TEXT(" 次     击败 ")
                + Digits(Row.Num(TEXT("kills"))) + TEXT(" 人     护盾 ") + Digits(Row.Num(TEXT("shield"))));
        }
        Portrait(Row.Str(TEXT("id")),650,Y+1,43,31);
        Edge(650,Y+1,43,31);
        Txt(708,Y+5,17,Row.Str(TEXT("name")),Paper);
        Txt(811,Y+6,16,Digits(Row.Num(TEXT("star"))) + TEXT(" 星"),Gold,2);
        P.Rect(838,Y+12,399,10,0x213C4B);
        P.Rect(838,Y+12,399.f*Amount/Top,10,Color,I == 0 ? 1.f : .78f);
        Txt(1321,Y+4,18,Digits(Amount),I == 0 ? Gold : Paper,2);
    }
    P.Rect(269,635,1062,1,Brass,.75f);
    if (!Kills.IsEmpty())
    {
        const FRecord Strike = At(Kills,Kill);
        const float Time = Strike.Real(TEXT("time"));
        const int32 Previous = (Kill+Kills.Num()-1)%Kills.Num();
        const int32 Following = (Kill+1)%Kills.Num();
        Key(283,654,88,42,TEXT("上一击"),TEXT("panel"),EStyle::Plain,Previous*10+Page%10,-1,TEXT("metrics"),16);
        Txt(425,664,17,Fraction(Kill+1,Kills.Num()),Sky,1);
        Key(480,654,88,42,TEXT("下一击"),TEXT("panel"),EStyle::Plain,Following*10+Page%10,-1,TEXT("metrics"),16);
        Fit(853,662,19,507,HitLine(Strike),Strike.Num(TEXT("side")) ? Coral : Jade,1);
        Key(1138,652,180,46,TEXT("回看  ") + Seconds(Time) + TEXT(" 秒"),TEXT("replay"),
            EStyle::Plain,FMath::Max(0,FMath::RoundToInt(Time*1000)-1350));
    }
    else Txt(800,659,18,TEXT("本回合无人退场"),Sky,1);

    Key(461,733,173,56,TEXT("大厅"),TEXT("home"));
    Key(653,733,191,56,TEXT("完整回放"),TEXT("replay"));
    const FString Label = bDemo ? TEXT("再战一场") : bStory ? (bWin ? TEXT("继续剧情") : TEXT("重整阵容")) : TEXT("继续对局");
    Key(865,730,274,62,Label,bDemo ? TEXT("exhibit") : TEXT("next"),EStyle::JadeSeal,bDemo ? (Stats.Num() > 6 ? 9 : 3) : -1,-1,{},22);
}

void FPage::Ending()
{
    const bool bStory = Mode == TEXT("story");
    const FString Id = D.Str(TEXT("companion"));
    Hit(0,0,1600,900,TEXT("noop"));
    if (bStory && !Id.IsEmpty())
    {
        // The hands, bamboo token and faces occupy the middle of the final paintings.
        P.Image(TEXT("epilogue/")+Id,0,0,1600,900);
        Shade(0,434,1600,301,Ink,0,.94f,false,48);
        P.Rect(0,735,1600,165,Ink,.94f);
        const FString Line = Id == TEXT("oak") ? TEXT("「空船一渡，照给八文。」") :
            Id == TEXT("moon") ? TEXT("「须问我家主人，那枝箭到底是谁拔的。」") :
            TEXT("「昨日在朋友家里吃面。」");
        Txt(800,579,23,Line,Paper,1);
        Banner(800,643,39,TEXT("梁山夜渡    ·    卷终"));
        Txt(800,708,19,TEXT("十二回读罢，与") + Heroes.Child(*Id).Str(TEXT("name")) + TEXT("同行。"),Sky,1);
        Key(570,778,207,58,TEXT("回看终战"),TEXT("replay"));
        Key(823,778,207,58,TEXT("返回大厅"),TEXT("home"),EStyle::JadeSeal);
        return;
    }
    P.Rect(0,0,1600,900,Ink,.63f);
    Frame(389,214,822,472,Gold,Dark,.96f);
    Mark(389,214,822,472);
    Crest(800,301,46);
    const FString Title = bStory ? FString(TEXT("梁山夜渡    ·    卷终")) :
        TEXT("八人会武    ·    第 ") + Digits(D.Num(TEXT("rank"))) + TEXT(" 名");
    Banner(800,357,34,Title);
    const FString Summary = bStory ?
        TEXT("十二回读罢，与") + Heroes.Child(*Id).Str(TEXT("name")) + TEXT("同行。") :
        Digits(D.Num(TEXT("wins"))) + TEXT(" 胜    ") + Digits(D.Num(TEXT("losses"))) + TEXT(" 负");
    Txt(800,443,22,Summary,Paper,1);
    Key(572,544,207,58,TEXT("回看终战"),TEXT("replay"));
    Key(821,544,207,58,TEXT("返回大厅"),TEXT("home"),EStyle::JadeSeal);
}
