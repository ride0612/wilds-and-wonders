// Capture the actual game viewport at predetermined simulation times. Screenshot
// IO is allowed to stall here. Only -JuyiBench measures interactive frame time.
void FSession::FilmStep()
{
    if(FPlatformTime::Seconds()-RealTime>1800){Fail(TEXT("录像超过限时"));return;}
    if(Wire.Busy() || !Data || View.Clock<Trigger || FScreenshotRequest::IsScreenshotRequested())return;
    struct FClip
    {
        const TCHAR* Mode;
        int32 Frames;
        float Start,Speed;
        const TCHAR* Hero=TEXT("");
        int32 Pose=0,Angle=0;
    };
    static constexpr FClip Reel[]={
        {TEXT("home"),90,0,1},
        {TEXT("study"),116,.01f,1,TEXT("wolf"),0},
        {TEXT("study"),108,.15f,1,TEXT("wolf"),5},
        {TEXT("study"),134,.27f,.5f,TEXT("wolf"),3},
        {TEXT("duel"),187,2.62f,1,TEXT("moon")},
        {TEXT("study"),89,.12f,1,TEXT("moon"),5},
        {TEXT("study"),98,.23f,.5f,TEXT("moon"),3},
        {TEXT("duel"),162,6.12f,1},
        {TEXT("duel"),120,9.48f,1},
        {TEXT("study"),109,.48f,1,TEXT("ash"),4},
        {TEXT("study"),104,.21f,1,TEXT("ash"),3},
        {TEXT("army"),236,.12f,1},
        {TEXT("army"),126,5.76f,1,TEXT("ember")},
        {TEXT("army"),132,9.56f,1},
        {TEXT("duel"),153,24.03f,.5f,TEXT("wolf")},
        {TEXT("duel"),114,27.87f,1}
    };
    int32 First=0,Index=0;
    while(Index<UE_ARRAY_COUNT(Reel) && FilmFrame>=First+Reel[Index].Frames)First+=Reel[Index++].Frames;
    const auto Path=ProofDir/TEXT("Film");
    if(Index==UE_ARRAY_COUNT(Reel))
    {
        FString Doc=FString::Printf(TEXT("{\"fps\":60,\"frames\":%d,\"width\":%d,\"height\":%d,\"shots\":[\n"),First,int32(Width),int32(Height));
        First=0;
        for(const FClip& Clip:Reel)
        {
            Doc+=FString::Printf(TEXT("%s{\"mode\":\"%s\",\"start\":%d,\"count\":%d,\"time\":%.5f,\"speed\":%.5f,\"hero\":\"%s\",\"pose\":%d,\"angle\":%d}"),
                First?TEXT(",\n"):TEXT(""),Clip.Mode,First,Clip.Frames,Clip.Start,Clip.Speed,Clip.Hero,Clip.Pose,Clip.Angle);
            First+=Clip.Frames;
        }
        Doc+=TEXT("\n]}\n");
        if(!FFileHelper::SaveStringToFile(Doc,*(Path/TEXT("film.json")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
        {
            Fail(TEXT("无法写入录像索引"));return;
        }
        FPlatformMisc::RequestExitWithStatus(false,0);
        return;
    }
    const auto& Clip=Reel[Index];
    const FString Mode(Clip.Mode);
    const bool Battle=Mode==TEXT("duel") || Mode==TEXT("army");
    const bool Inspect=Mode==TEXT("study");
    if(Index!=FilmCut)
    {
        if(!Index)IFileManager::Get().MakeDirectory(*Path,true);
        const bool NewMode=Index==0 || Mode!=Reel[Index-1].Mode;
        FilmCut=Index;
        Settle=7;
        if(View.Study>=0 && !Inspect){Execute(FOrder(TEXT("study")));Clear();}
        Scene.Seek();
        if(NewMode && Battle)
        {
            View.Follow=Mode==TEXT("duel");
            Send(FOrder(TEXT("exhibit"),View.Follow?3:9));
            return;
        }
        if(!Battle && !Is(TEXT("home"))){Send(FOrder(TEXT("home")));return;}
    }
    const float Time=Clip.Start+float(FilmFrame-First)*Clip.Speed/60.f;
    if(Inspect)
    {
        if(Settle==7)
        {
            const int32 Slot=Array(Data,TEXT("heroIds")).IndexOfByPredicate([&](const auto& V){return V->AsString()==Clip.Hero;});
            if(Slot==INDEX_NONE){Fail(TEXT("检阅缺少好汉"));return;}
            Execute(FOrder(TEXT("study"),Slot));
            Execute(FOrder(TEXT("pose"),Clip.Pose));
            Execute(FOrder(TEXT("angle"),Clip.Angle));
            View.StudySpeed=Clip.Speed;
            if(Clip.Pose==5)View.StudyZoom=1.36f;
        }
        View.StudyTime=Time;
        if(Clip.Pose==5 || Clip.Pose==0)
        {
            const float OrbitT=float(FilmFrame-First)/FMath::Max(1,Clip.Frames-1);
            Scene.Orbit=FMath::Lerp(-.405f,.34f,Smooth(OrbitT));
        }
    }
    if(Battle)
    {
        if(!Is(TEXT("combat")) || Time>View.Duration+.01f){Fail(TEXT("战报与录像长度不符"));return;}
        View.Focus=Clip.Hero[0]?Scene.HeroIndex(Clip.Hero):INDEX_NONE;
        if(Clip.Hero[0] && View.Focus==INDEX_NONE){Fail(TEXT("录像跟拍对象缺失"));return;}
        View.FocusZoom=Mode==TEXT("army")?1.84f:2.28f;
        View.Paused=false;
        View.Time=Time;
        View.Speed=Clip.Speed;
    }
    if(Settle>0){--Settle;return;}
    const FString Name=Path/FString::Printf(TEXT("frame%05d.png"),FilmFrame++);
    FScreenshotRequest::RequestScreenshot(Name,false,false);
}
