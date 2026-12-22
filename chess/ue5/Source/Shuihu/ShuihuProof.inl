// A local, opt-in run. It uses the same UI actions and a separate save directory.
// It emits only the game's own viewport and a summary of the measured frames.
void FSession::TourStep()
{
    if(Wire.Busy() || !Data || !Fault.IsEmpty())return;
    if(Demo)
    {
        if(Is(TEXT("home")) && View.Clock>1.f)
        {
            View.Follow=true;Send(FOrder(TEXT("exhibit"),3));
        }
        else if(Is(TEXT("combat")) && View.Time>=View.Duration)
            Send(FOrder(TEXT("exhibit"),Scene.Count()>6?3:9));
        return;
    }
    if(Proof && FPlatformTime::Seconds()-RealTime>150)
    {
        Fail(TEXT("测试超过限时"));return;
    }
    if(View.Clock<Trigger || View.Clock-Arrived<.4f || FScreenshotRequest::IsScreenshotRequested())return;
    auto Wait=[&](float S){Trigger=View.Clock+S; ++Step;};
    auto See=[&](const TCHAR* Key,const TCHAR* Want,float D=1.2f)
    {
        if(!Is(Want))
        {
            Fail(FString::Printf(TEXT("At %s expected %s but got %s"),Key,Want,*Phase));
            return;
        }
        const FString Path=ProofDir/(FString(Key)+TEXT(".png"));
        FScreenshotRequest::RequestScreenshot(Path,false,false);
        UE_LOG(LogTemp,Display,TEXT("SHUIHU | frame %s %.2f | %d alive"),Key,View.Time,Scene.Live());
        Wait(Tour?D:.24f);
    };
    const auto Act=[&](FOrder O){Execute(O);Wait(Tour?.74f:.32f);};
    switch(Step)
    {
        case 0: See(TEXT("01-home"),TEXT("home"),2.8f);break;
        case 1: Act(FOrder(TEXT("new"),0,0,TEXT("story")));break;
        case 2: See(TEXT("02-story"),TEXT("story"),3.3f);break;
        case 3: Act(FOrder(TEXT("skip")));break;
        case 4: See(TEXT("03-prepare"),TEXT("prepare"),2.3f);break;
        case 5: Act(FOrder(TEXT("buy"),0));break;
        case 6: Act(FOrder(TEXT("move"),3,17));break;
        case 7: View.Selected=17;See(TEXT("04-plan"),TEXT("prepare"),1.4f);break;
        case 8: Clear();Act(FOrder(TEXT("start")));break;
        case 9: if(View.Time>=1.5f)See(TEXT("05-campaign"),TEXT("combat"),2.9f);break;
        case 10: Act(FOrder(TEXT("finish")));break;
        case 11: See(TEXT("06-report"),TEXT("result"),2.6f);break;
        case 12: Act(FOrder(TEXT("replay"),980));break;
        case 13: View.Paused=true;See(TEXT("07-replay"),TEXT("combat"),1.4f);break;
        case 14: Act(FOrder(TEXT("finish")));break;
        case 15: Act(FOrder(TEXT("home")));break;
        case 16: Act(FOrder(TEXT("load"),-1,-1,TEXT("story")));break;
        case 17: See(TEXT("08-resume"),TEXT("result"));break;
        case 18: View.Follow=true;Act(FOrder(TEXT("exhibit"),3));break;
        case 19: if(View.Time>=2.12f)See(TEXT("09-night"),TEXT("combat"));break;
        case 20: if(View.Time>=6.18f)See(TEXT("10-duel"),TEXT("combat"),3.4f);break;
        case 21: View.Follow=false;Act(FOrder(TEXT("exhibit"),9));break;
        case 22: if(View.Time>=1.385f)See(TEXT("11-fire"),TEXT("combat"));break;
        case 23: if(View.Time>=3.42f)See(TEXT("12-crowd"),TEXT("combat"),2.6f);break;
        case 24: View.Follow=true;View.Speed=2;Wait(.9f);break;
        case 25: See(TEXT("13-follow"),TEXT("combat"));break;
        case 26:
            if(View.Time<View.Duration)break;
            if(Scene.Live()<=0 || Scene.Live()>=18){Fail(TEXT("演武存活数异常"));break;}
            Act(FOrder(TEXT("finish")));break;
        case 27: See(TEXT("14-victory"),TEXT("result"));break;
        case 28: Act(FOrder(TEXT("next")));break;
        case 29: Act(FOrder(TEXT("new"),1,1,TEXT("solo")));break;
        case 30:
            if(Is(TEXT("draft")) || Is(TEXT("augment")))See(TEXT("15-solo"),*Phase);
            else See(TEXT("15-solo"),TEXT("prepare"));
            break;
        case 31: Act(FOrder(TEXT("home")));break;
        case 32: Act(FOrder(TEXT("panel"),11,-1,TEXT("heroes")));break;
        case 33: See(TEXT("16-catalog"),TEXT("home"));break;
        case 34: Act(FOrder(TEXT("study"),11));break;
        case 35: See(TEXT("17-wolf"),TEXT("home"));break;
        case 36: Act(FOrder(TEXT("pose"),4));break;
        case 37: See(TEXT("18-views"),TEXT("home"),2.3f);break;
        case 38: Act(FOrder(TEXT("pose"),3));break;
        case 39: See(TEXT("19-lance"),TEXT("home"),2.7f);break;
        case 40: Act(FOrder(TEXT("study"),16));break;
        case 41: See(TEXT("20-moon"),TEXT("home"),1.6f);break;
        case 42: Act(FOrder(TEXT("angle"),3));break;
        case 43: Act(FOrder(TEXT("pose"),1));break;
        case 44: See(TEXT("21-orbit"),TEXT("home"),3.8f);break;
        case 45: Act(FOrder(TEXT("study")));break;
        case 46: Act(FOrder(TEXT("panel")));break;
        case 47:
        {
            if(!Is(TEXT("home"))){Fail(TEXT("返回大厅失败"));break;}
            const FString Summary=FString::Printf(TEXT("{\"ok\":true,\"frames\":%d,\"seconds\":%.3f,\"meanFPS\":%.2f,\"longestFrameMs\":%.2f,\"width\":%.0f,\"height\":%.0f}"),
                Measured,Seconds,Measured/FMath::Max(.001f,Seconds),Slow*1000,Width,Height);
            FFileHelper::SaveStringToFile(Summary,*(ProofDir/TEXT("smoke.json")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            UE_LOG(LogTemp,Display,TEXT("SHUIHU | complete %s"),*Summary);
            if(Proof)FPlatformMisc::RequestExitWithStatus(false,0);
            if(Tour){Tour=false;Demo=true;View.Speed=1;}
            ++Step;
            break;
        }
        default:break;
    }
}
