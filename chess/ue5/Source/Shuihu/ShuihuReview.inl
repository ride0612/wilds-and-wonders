// A visible run with live gameplay, sound, HUD and local opponent simulation.
// Avoid PNG writes and engine delta-time clamping during the measured interval.
void FSession::BenchStep()
{
    const double Now=FPlatformTime::Seconds();
    if(Now-RealTime>180){Fail(TEXT("帧时间检查超时"));return;}
    if(Wire.Busy() || !Data || View.Clock<Trigger)return;
    if(Step==0)
    {
        View.Follow=false;
        Timings.Reserve(6000);
        Send(FOrder(TEXT("exhibit"),9));
        Step=1;
        return;
    }
    if(Step!=1 || !Is(TEXT("combat")) || View.Time<.50f)return;
    if(SampleClock>0)
    {
        const double Span=(Now-SampleClock)*1000.;
        Timings.Add(Span);
        if(Span>MaxSample){MaxSample=Span;MaxSampleAt=View.Time;}
    }
    SampleClock=Now;
    if(View.Time<View.Duration)return;
    ++Step;
    if(Timings.Num()<2 || Scene.Count()!=18){Fail(TEXT("实机样本不完整"));return;}
    Timings.Sort();
    double Total=0;
    int32 Above16=0,Above33=0,Above50=0;
    for(const double T:Timings)
    {
        Total+=T;
        Above16+=T>1000./60.;Above33+=T>1000./30.;Above50+=T>50.;
    }
    const int32 N=Timings.Num();
    const auto Quantile=[&](double P){return Timings[FMath::Clamp(FMath::CeilToInt(P*N)-1,0,N-1)];};
    const FString Report=FString::Printf(TEXT("{\"width\":%d,\"height\":%d,\"quality\":%d,\"cameo\":%s,\"actors\":%d,\"detail\":%d,\"frames\":%d,\"seconds\":%.4f,\"fps\":%.2f,\"p50_ms\":%.3f,\"p95_ms\":%.3f,\"p99_ms\":%.3f,\"max_ms\":%.3f,\"over16_67\":%d,\"over33_33\":%d,\"over50\":%d,\"slowest_at_s\":%.4f}\n"),
        int32(Width),int32(Height),View.Quality,View.Cameo&&View.Quality>0?TEXT("true"):TEXT("false"),
        Scene.Count(),Scene.DetailCount(),N,Total/1000.,N*1000./Total,Quantile(.5),Quantile(.95),Quantile(.99),Timings.Last(),Above16,Above33,Above50,MaxSampleAt);
    const FString Target=ProofDir/FString::Printf(TEXT("bench-q%d%s.json"),View.Quality,View.Cameo?TEXT(""):TEXT("-plain"));
    if(!FFileHelper::SaveStringToFile(Report,*Target,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
    {
        Fail(TEXT("帧时间记录无法保存"));return;
    }
    UE_LOG(LogTemp,Display,TEXT("SHUIHU | benchmark %s"),*Report);
    FPlatformMisc::RequestExitWithStatus(false,0);
}

// Inspect the actual game view for every hero, with no free camera or alternate mesh.
void FSession::RosterStep()
{
    if(FPlatformTime::Seconds()-RealTime>420){Fail(TEXT("好汉检阅超时"));return;}
    if(Wire.Busy() || !Data || View.Clock<Trigger || View.Clock-Arrived<.25f || FScreenshotRequest::IsScreenshotRequested())return;
    const auto& Ids=Array(Data,TEXT("heroIds"));
    if(Ids.Num()!=24){Fail(TEXT("图鉴未收齐"));return;}
    const FString Out=ProofDir/TEXT("Roster");
    if(Step==0)IFileManager::Get().MakeDirectory(*Out,true);
    constexpr int32 Modes[]={0,4,5,5,3,3,3};
    constexpr int32 Angles[]={0,0,0,1,0,0,0};
    constexpr float Times[]={.42f,0.f,.53f,.92f,.77f,1.05f,1.2f};
    const int32 N=UE_ARRAY_COUNT(Modes);
    const int32 I=Step/(2*N),J=(Step/2)%N;
    if(I>=Ids.Num())
    {
        FFileHelper::SaveStringToFile(TEXT("ok"),*(Out/TEXT("roster-check.txt")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        FPlatformMisc::RequestExitWithStatus(false,0);
        return;
    }
    if(Step%2==0)
    {
        if(!J)Execute(FOrder(TEXT("study"),I));
        if(View.StudyArtRatio<=0 || View.Study!=I){Fail(TEXT("造型稿与好汉不匹配"));return;}
        Execute(FOrder(TEXT("pose"),Modes[J]));
        Execute(FOrder(TEXT("angle"),Angles[J]));
        View.Still=true;View.StudyTime=Times[J];
    }
    else
    {
        const FString Name=Out/FString::Printf(TEXT("%02d-%s-%d.png"),I,*Ids[I]->AsString(),J);
        FScreenshotRequest::RequestScreenshot(Name,false,false);
    }
    ++Step;
    Trigger=View.Clock+.075f;
}
