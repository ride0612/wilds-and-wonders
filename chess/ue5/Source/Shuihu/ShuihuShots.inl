// Repeatable art review. The card proof is a view-only fixture. The server
// keeps the shop roll, economy, AI, skill timings and campaign state intact.
void FSession::ShotStep()
{
    if(FPlatformTime::Seconds()-RealTime>170){Fail(TEXT("实机检查超时"));return;}
    if(Wire.Busy() || !Data || View.Clock<Trigger || View.Clock-Arrived<.23f || FScreenshotRequest::IsScreenshotRequested())return;
    const auto Next=[&](){Trigger=View.Clock+.15f;++Step;};
    const auto Shot=[&](const FString& Label)
    {
        FScreenshotRequest::RequestScreenshot(ProofDir/(Label+TEXT(".png")),false,false);
        UE_LOG(LogTemp,Display,TEXT("SHUIHU | art %s, time=%.4f study=%.4f"),*Label,View.Time,View.StudyTime);
        Next();
    };
    const auto Theatre=[&](float T)
    {
        View.Time=T;
        View.Paused=true;
        Scene.Seek();
    };
    if(Step==5 || Step==22)
    {
        // Sweep the live HUD hit zones, including overlaps. A stationary tap
        // on each bout's first marker must still jump to its lead-in.
        TGuardValue<float> X(View.MouseX,BattleTrack::Left);
        TGuardValue<float> Y(View.MouseY,BattleTrack::Y);
        TGuardValue<float> Start(LastPointer,View.MouseX);
        TGuardValue<FOrder> Press(Pressed,AtMouse());
        TGuardValue<bool> Drag(Seeking,true);
        bool Valid=Pressed.Id==TEXT("scrub") && Pressed.N==0;
        // Every 50 ms combat tick is on a 60 Hz frame boundary.
        for(int32 I=1;I<=3600 && Valid;++I)
            Valid=BattleTrack::Seconds(50*I)==BattleTrack::Seconds(3*I,60);
        for(int32 I=1;I<=int32(BattleTrack::Width) && Valid;++I)
        {
            View.MouseX=BattleTrack::Left+I;
            const FOrder Hit=AtMouse();
            Valid=Hit.Id==TEXT("scrub") && Hit.N>=Pressed.N &&
                  FMath::Abs(Hit.N-FMath::RoundToInt(View.Duration*1000*I/BattleTrack::Width))<=1;
            Pressed=Hit;
        }
        Seeking=false;
        const float Mark=Step==5?7.55f:2.60f;
        LastPointer=View.MouseX=BattleTrack::Left+BattleTrack::Width*Mark/View.Duration;
        Pressed=AtMouse();
        Seeking=true;
        Valid=Valid && Pressed.Id==TEXT("cue") && AtMouse().N==FMath::RoundToInt(1000*Mark)-1350;
        View.MouseX+=5;
        Valid=Valid && AtMouse().Id==TEXT("scrub");
        // A click and a fast drag can both arrive at the same diamond inside
        // one tick. Replay both sequences through the actual input dispatcher.
        Seeking=false;
        ResetPointer();
        const float Target=Step==5?24.75f:Mark;
        const float EndX=BattleTrack::Left+BattleTrack::Width*Target/View.Duration;
        const auto Gesture=[&](float From,float To,float Expected)
        {
            const bool Paused=View.Paused;
            ButtonEvents.Add({From,BattleTrack::Y,true});
            ButtonEvents.Add({To,BattleTrack::Y,false});
            DispatchButtons();
            return !Held && !Seeking && View.Paused==Paused && FMath::Abs(View.Time-Expected)<.002f;
        };
        Valid=Valid && Gesture(BattleTrack::Left+87.f,EndX,Target)
                    && Gesture(EndX,EndX,Target-1.35f)
                    && Gesture(EndX,BattleTrack::Left,0.f);
        // Use integer screen coordinates like Windows. The nearest pixel
        // must land on the hit, the following pixel must stay freely seekable.
        for(const FIntPoint Size:{FIntPoint(1280,720),FIntPoint(1600,900),FIntPoint(1920,1080),
                                  FIntPoint(2560,1080),FIntPoint(1024,768),FIntPoint(3840,2160)})
        {
            TGuardValue<float> W(Width,float(Size.X)),H(Height,float(Size.Y));
            const float Scale=FMath::Min(Width/1600.f,Height/900.f);
            const float Pixel=FMath::RoundToFloat((EndX-800.f)*Scale+Width*.5f);
            const float Center=(Pixel-Width*.5f)/Scale+800.f;
            const float After=Center+1.f/Scale;
            Valid=Valid && Gesture(BattleTrack::Left,Center,Target)
                        && Gesture(Center,Center,Target-1.35f)
                        && Gesture(BattleTrack::Left,After,BattleTrack::Fraction(After)*View.Duration);
        }
        if(!Valid){Fail(TEXT("演武时间轴异常"));return;}
    }
    if(Step==0){Execute(FOrder(TEXT("new"),0,0,TEXT("story")));Next();return;}
    if(Step==1){Execute(FOrder(TEXT("skip")));Next();return;}
    if(Step==2)
    {
        FRows Cards;
        for(auto Id:{TEXT("wolf"),TEXT("moon"),TEXT("frost"),TEXT("thorn"),TEXT("oak")})
        {
            auto Hero=Child(Child(Data,TEXT("heroes")),Id);
            if(!Hero){Fail(TEXT("卡片缺少好汉"));return;}
            auto Copy=MakeShared<FJsonObject>(*Hero);
            Copy->SetBoolField(TEXT("canBuy"),true);
            Cards.Add(MakeShared<FJsonValueObject>(Copy));
        }
        Data->SetArrayField(TEXT("shop"),Cards);
        Next();return;
    }
    if(Step==3){Shot(TEXT("Review-Cards"));return;}
    if(Step==4){View.Follow=true;Send(FOrder(TEXT("exhibit"),3));Next();return;}
    if(Step>=5 && Step<21)
    {
        constexpr float Spots[]={3.4f,7.6f,10.38f,24.65f,24.80f,24.90f,24.99f,25.11f};
        const int32 Index=(Step-5)/2;
        if((Step-5)%2==0){Theatre(Spots[Index]);Next();}
        else Shot(FString::Printf(TEXT("Review-Duel-%d"),Index));
        return;
    }
    if(Step==21){View.Follow=false;Send(FOrder(TEXT("exhibit"),9));Next();return;}
    if(Step>=22 && Step<42)
    {
        constexpr float Spots[]={2.35f,2.60f,3.42f,6.05f,6.25f,6.45f,10.35f,10.5f,10.65f,12.05f};
        const int32 Index=(Step-22)/2;
        if((Step-22)%2==0){Theatre(Spots[Index]);Next();}
        else Shot(FString::Printf(TEXT("Review-Army-%d"),Index));
        return;
    }
    if(Step==42){Send(FOrder(TEXT("home")));Next();return;}
    if(Step>=43 && Step<83)
    {
        constexpr int32 Modes[]={0,4,5,5,1,2,3,3,3,3};
        constexpr int32 Faces[]={0,0,0,1,1,0,0,0,0,2};
        constexpr float Clocks[]={.32f,0.f,.62f,.72f,.38f,.54857f,.545f,.77f,.91f,1.034f};
        const int32 Index=(Step-43)/2;
        const int32 Frame=Index%10;
        const int32 Who=Index/10;
        if((Step-43)%2==0)
        {
            if(!Frame)Execute(FOrder(TEXT("study"),Who?16:11));
            Execute(FOrder(TEXT("pose"),Modes[Frame]));
            Execute(FOrder(TEXT("angle"),Faces[Frame]));
            View.Still=true;View.StudyTime=Clocks[Frame];
            Next();
        }
        else Shot(FString::Printf(TEXT("Review-%s-%d"),Who?TEXT("Yan"):TEXT("Lin"),Frame));
        return;
    }
    if(Step==83 || Step==85)
    {
        Execute(FOrder(TEXT("study"),Step==83?11:16));
        Execute(FOrder(TEXT("pose"),0));
        Execute(FOrder(TEXT("studyArt")));
        if(!View.StudyArt){Fail(TEXT("三视图加载异常"));return;}
        Next();return;
    }
    if(Step==84 || Step==86)
    {
        View.MouseX=Step==84?287:284;View.MouseY=Step==84?192:172;
        Shot(Step==84?TEXT("Review-Lin-Sheet"):TEXT("Review-Yan-Sheet"));return;
    }
    if(Step==87)
    {
        Execute(FOrder(TEXT("study")));
        Execute(FOrder(TEXT("panel"),0,-1,TEXT("settings")));
        Next();return;
    }
    if(Step==88){Shot(TEXT("Review-Options"));return;}
    if(Step==89){Clear();View.Follow=true;Send(FOrder(TEXT("exhibit"),3));Next();return;}
    if(Step>=90 && Step<110)
    {
        constexpr float Times[]={3.1f,3.48f,3.55f,6.55f,7.68f,10.39f,24.53f,24.78f,24.92f,25.10f};
        const int32 Frame=(Step-90)/2;
        if(Step%2==0){Theatre(Times[Frame]);Next();}
        else
        {
            View.Paused=false;
            Shot(FString::Printf(TEXT("Review-Cast-%d"),Frame));
        }
        return;
    }
    if(Step==110){Send(FOrder(TEXT("home")));Next();return;}
    if(Step>=111 && Step<115)
    {
        const bool Lin=Step<113;
        if((Step-111)%2==0)
        {
            Execute(FOrder(TEXT("study"),Lin?11:16));
            Execute(FOrder(TEXT("pose"),5));
            View.StudyZoom=1.6f;
            View.Still=true;View.StudyTime=.47f;Scene.Orbit=Lin?.19f:-.28f;
            Next();Trigger+=.4f;return;
        }
        Shot(Lin?TEXT("Review-Lin-Zoom"):TEXT("Review-Yan-Zoom"));return;
    }
    if(Step==115){Execute(FOrder(TEXT("study")));Clear();Send(FOrder(TEXT("exhibit"),3));Next();return;}
    if(Step>=116 && Step<126)
    {
        constexpr float Moments[]={3.48f,4.92f,24.78f,26.60f,28.87f};
        const int32 Slot=(Step-116)/2;
        if((Step%2)==0)
        {
            View.Focus=Scene.HeroIndex(Slot==0?TEXT("moon"):Slot==3?TEXT("thorn"):TEXT("wolf"));
            if(View.Focus==INDEX_NONE){Fail(TEXT("跟拍角色缺失"));return;}
            View.FocusZoom=Slot==1?2.84f:2.28f;
            Theatre(Moments[Slot]);Next();
        }
        else
        {
            if((Slot==3)!=(View.Focus==INDEX_NONE)){Fail(TEXT("跟拍脱离时机异常"));return;}
            View.Paused=false;
            Shot(FString::Printf(TEXT("Review-Focus-%d"),Slot));
        }
        return;
    }
    if(Step>=126 && Step<142)
    {
        constexpr float Beats[]={3.28f,3.32f,3.37f,3.40f,24.60f,24.84f,24.92f,25.10f};
        const int32 Slot=(Step-126)/2;
        if((Step%2)==0)
        {
            View.Focus=Scene.HeroIndex(Slot<4?TEXT("moon"):TEXT("wolf"));
            if(View.Focus==INDEX_NONE){Fail(TEXT("跟拍角色缺失"));return;}
            View.FocusZoom=2.28f;
            Theatre(Beats[Slot]);Next();
        }
        else
        {
            View.Paused=false;
            Shot(FString::Printf(TEXT("Review-Beat-%d"),Slot));
        }
        return;
    }
    if(Step==142)
    {
        const int32 Before=FMath::RoundToInt(View.Time*60);
        Execute(FOrder(TEXT("battleStep"),-1));
        if(!View.Paused || FMath::RoundToInt(View.Time*60)!=Before-1){Fail(TEXT("回退一帧异常"));return;}
        Execute(FOrder(TEXT("battleStep"),1));
        if(FMath::RoundToInt(View.Time*60)!=Before){Fail(TEXT("前进一帧异常"));return;}
        Execute(FOrder(TEXT("follow")));
        if(View.Focus!=INDEX_NONE){Fail(TEXT("未能解除锁定"));return;}
        Next();return;
    }
    if(Step==143)
    {
        // Reproduce a fast 720p drag in the active viewport, then allow the
        // rendered scene a full frame to consume the selected combat time.
        const float Scale=FMath::Min(Width/1600.f,Height/900.f);
        const float Mark=BattleTrack::Left+BattleTrack::Width*24.75f/View.Duration;
        const float Pixel=FMath::RoundToFloat((Mark-800.f)*Scale+Width*.5f);
        ButtonEvents.Add({BattleTrack::Left,BattleTrack::Y,true});
        ButtonEvents.Add({(Pixel-Width*.5f)/Scale+800.f,BattleTrack::Y,false});
        DispatchButtons();Next();return;
    }
    if(Step==144)
    {
        if(!View.Paused || View.Time!=24.75f || Scene.Live()!=2)
        {
            Fail(FString::Printf(TEXT("击败标记与场上存活人数不符 (%.9f / %d / %d)"),
                                 View.Time,Scene.Live(),int32(View.Paused)));return;
        }
        Shot(TEXT("Review-Marker"));return;
    }
    if(Step==145){View.Follow=false;Send(FOrder(TEXT("exhibit"),9));Next();return;}
    if(Step>=146 && Step<158)
    {
        constexpr float Moments[]={.093f,.225f,.32f,.48f,.596f,.74f};
        const int32 Index=(Step-146)/2;
        if(Step%2==0){Theatre(Moments[Index]);Next();}
        else Shot(FString::Printf(TEXT("Review-Leap-%d"),Index));
        return;
    }
    FFileHelper::SaveStringToFile(TEXT("ok"),*(ProofDir/TEXT("art-check.txt")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    FPlatformMisc::RequestExitWithStatus(false,0);
}
