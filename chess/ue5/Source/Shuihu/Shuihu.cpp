#include "Shuihu.h"
#include "ShuihuCanvas.h"
#include "ShuihuHUD.h"
#include "ShuihuScene.h"
#include "ShuihuSound.h"
#include "Camera/PlayerCameraManager.h"
#include "Engine/Canvas.h"
#include "Engine/Font.h"
#include "Fonts/CompositeFont.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "HAL/IConsoleManager.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/FileHelper.h"
#include "Modules/ModuleManager.h"
#include "RHI.h"
#include "UnrealClient.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl,Shuihu,"Shuihu");

AShuihuMode::AShuihuMode()
{
    HUDClass=AShuihuTable::StaticClass();
    DefaultPawnClass=nullptr;
    bStartPlayersAsSpectators=false;
}

namespace Shuihu
{
class FSession : public TSharedFromThis<FSession>
{
    AShuihuTable& Surface;
    APlayerController* Player;
    FWire Wire;
    FScene Scene;
    FSound Audio;
    FRecord Data;
    FView View;
    FOrder Last,Pressed;
    FString Phase,Folder,Fault;
    TArray<FZone> Zones;
    struct FButtonSample { float X,Y; bool Down; };
    TArray<FButtonSample,TInlineAllocator<4>> ButtonEvents;
    TWeakObjectPtr<UGameViewportClient> MouseViewport;
    FDelegateHandle MouseHandle;
    bool Held=false;
    float FadeAt=0,StartAt=0,Arrived=0;
    float Width=1600,Height=900;
    int32 DragSlot=-1;
    bool Ready=false,Seeking=false,WasPaused=false,Turning=false;
    float LastPointer=0;
    bool Proof=false,Tour=false,Demo=false,Shots=false;
    // Taking control stops the tour, but must never resume saving its settings.
    bool Isolated=false;
    bool Bench=false,Roster=false,Film=false;
    int32 FilmFrame=0,FilmCut=-1,Settle=0;
    double SampleClock=0,MaxSample=0;
    float MaxSampleAt=0;
    TArray<double> Timings;
    int32 Step=0;
    float Trigger=0,Seconds=0,Slow=0;
    int32 Measured=0;
    FString ProofDir;
    double RealTime=0;

    bool Is(const TCHAR* Name) const {return Phase==Name;}
    void Notify(const FString& S)
    {
        View.Toast=S;FadeAt=View.Clock+2.1f;
    }
    void Fail(const FString& S)
    {
        Fault=S;
        UE_LOG(LogTemp,Error,TEXT("SHUIHU | %s"),*S);
        if(Proof)
        {
            FFileHelper::SaveStringToFile(S,*(ProofDir/TEXT("failed.txt")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
            FPlatformMisc::RequestExitWithStatus(false,4);
        }
    }

    void Visuals()
    {
        auto Set=[](const TCHAR* Key,float Value)
        {
            if(auto* C=IConsoleManager::Get().FindConsoleVariable(Key))C->Set(Value,ECVF_SetByGameOverride);
        };
        const int32 Q=View.Quality;
        Set(TEXT("r.Shadow.MaxCSMResolution"),Q==0?1024:Q==2?4096:2048);
        Set(TEXT("r.ShadowQuality"),Q==0?2:Q==2?5:4);
        Set(TEXT("r.AmbientOcclusionLevels"),Q==0?0:1);
        Set(TEXT("r.BloomQuality"),Q==0?0:Q==2?5:3);
        Set(TEXT("r.ScreenPercentage"),Q==0?82:Q==2?135:100);
        Set(TEXT("r.FXAA.Quality"),Q==0?2:Q==2?5:4);
    }
    void Options()
    {
        if(Isolated)return;
        GConfig->SetBool(TEXT("Juyi"),TEXT("Muted"),View.Muted,GGameUserSettingsIni);
        GConfig->SetInt(TEXT("Juyi"),TEXT("Quality"),View.Quality,GGameUserSettingsIni);
        GConfig->SetBool(TEXT("Juyi"),TEXT("Follow"),View.Follow,GGameUserSettingsIni);
        GConfig->SetBool(TEXT("Juyi"),TEXT("Cameo"),View.Cameo,GGameUserSettingsIni);
        GConfig->Flush(false,GGameUserSettingsIni);
    }

    void Send(const FOrder& Order)
    {
        if(Wire.Busy())return;
        if(!Wire.Send(Order)){Fail(TEXT("棋局进程已退出，请点击重新连接。"));return;}
        StartAt=View.Clock;Last=Order;
    }

    void Receive()
    {
        FRecord Result;
        if(!Wire.Poll(Result))return;
        if(!Result){Fail(TEXT("棋局数据未能读取，请重新连接。"));return;}
        if(!Flag(Result,TEXT("ok")))
        {
            const auto Msg=Str(Result,TEXT("msg"));
            UE_LOG(LogTemp,Warning,TEXT("SHUIHU rejected %s: %s"),*Last.Action,*Msg);
            if(Proof || !Data){Fail(Msg);return;}
            Notify(Msg);
            if(Is(TEXT("combat")))View.Paused=true;
            return;
        }
        const auto Old=Phase;
        Data=Result; Phase=Str(Data,TEXT("phase"));
        if(!Scene.Apply(Data,View)){Fail(TEXT("模型或战斗记录不完整，请检查安装文件。"));return;}
        Arrived=View.Clock;
        if(Phase!=Old || Is(TEXT("combat")))
        {
            ResetPointer(); Zones.Reset();
            View.Selected=-1;View.Item=-1;
            View.Toast.Reset(); View.Paused=false; DragSlot=-1;
        }
        if(!Scene.Occupied(View.Selected))View.Selected=-1;
        if(Last.Action==TEXT("move")||Last.Action==TEXT("deploy")||Last.Action==TEXT("undo")||Last.Action==TEXT("sell"))View.Selected=-1;
        if(Last.Action==TEXT("equip")||Last.Action==TEXT("combine")||Last.Action==TEXT("undo"))View.Item=-1;
        const auto Msg=Str(Result,TEXT("msg"));
        if(!Msg.IsEmpty() && Msg.Len()<42 && (Is(TEXT("prepare")) || Last.Action==TEXT("load")))Notify(Msg);
        Audio.Update(Phase,View.Muted || Film);
        if(Is(TEXT("combat")))
        {
            if(Last.Action==TEXT("replay") && Last.N>0)View.Time=FMath::Min(View.Duration,BattleTrack::Seconds(Last.N));
            if(!Flag(Data,TEXT("review")))Audio.Play(TEXT("gong"),.35f);
        }
        else if(Is(TEXT("result"))||Is(TEXT("end")))
            Audio.Play(Flag(Child(Data,TEXT("result")),TEXT("win"))?TEXT("win"):TEXT("lose"),.58f);
        else if(Last.Action==TEXT("buy"))Audio.Play(Msg.Contains(TEXT("星"))?TEXT("star"):TEXT("buy"),.58f);
        else if(Last.Action==TEXT("move")||Last.Action==TEXT("deploy"))Audio.Play(TEXT("deploy"),.5f);
        else if(Last.Action==TEXT("roll"))Audio.Play(TEXT("roll"),.52f);
        UE_LOG(LogTemp,Display,TEXT("SHUIHU | %s -> %s | actors=%d total=%.3f | %.1f ms"),
            *Last.Action,*Phase,Scene.Count(),View.Duration,(View.Clock-StartAt)*1000.f);
    }

    static float SheetRatio(const FString& Key)
    {
        // Read only IHDR while browsing. Decode the full-size sheet on demand.
        const FString Name=FPaths::ProjectContentDir()/TEXT("Folio/Art/turns")/(Key+TEXT(".png"));
        TUniquePtr<FArchive> File(IFileManager::Get().CreateFileReader(*Name,FILEREAD_Silent));
        if(!File || File->TotalSize()<24)return 0;
        uint8 Header[24]{};
        File->Serialize(Header,24);
        if(File->IsError() || Header[0]!=137 || Header[1]!='P' || Header[12]!='I')return 0;
        const auto Size=[&](int32 I){return (uint32(Header[I])<<24)|(uint32(Header[I+1])<<16)|(uint32(Header[I+2])<<8)|Header[I+3];};
        return Size(20)>0?float(Size(16))/Size(20):0.f;
    }
    void Clear()
    {
        View.Selected=-1; View.Item=-1; DragSlot=-1; View.Panel.Reset(); View.Page=0; View.Toast.Reset();
    }
    void Execute(const FOrder& Order)
    {
        const auto& A=Order.Action;
        if(A.IsEmpty()||A==TEXT("noop"))return;
        if(A==TEXT("study"))
        {
            const auto& Ids=Array(Data,TEXT("heroIds"));
            Turning=false;
            if(Ids.IsValidIndex(Order.N))
            {
                const FString Key=Ids[Order.N]->AsString();
                if(!Scene.Show(Key)){Notify(TEXT("该好汉尚未入卷"));return;}
                View.Panel.Reset(); View.StudyTime=0;
                if(View.Study<0){View.Pose=0;View.Angle=0;View.Still=false;View.StudySpeed=1;View.StudyZoom=1;}
                View.Study=Order.N;
                View.StudyArtRatio=SheetRatio(Key);
                if(View.StudyArtRatio<=0)View.StudyArt=false;
            }
            else
            {
                Scene.Show(TEXT(""));
                View.StudyArt=false;View.StudyArtRatio=0;
                View.Panel=TEXT("heroes");View.Page=FMath::Max(0,View.Study);View.Study=-1;
            }
            Audio.Play(TEXT("click"),.4f);return;
        }
        if(A==TEXT("studyArt"))
        {
            if(View.Study>=0 && View.StudyArtRatio>0 && View.Pose!=2 && View.Pose!=3)
            {
                Turning=false;
                View.StudyArt=!View.StudyArt;
                Audio.Play(TEXT("click"),.35f);
            }
            return;
        }
        if(A==TEXT("pose"))
        {
            View.StudyArt=false;View.StudyZoom=1;
            View.Pose=FMath::Clamp(Order.N,0,5);View.StudyTime=0;View.Still=false;
            if(View.Pose==4)Scene.Orbit=0;
            Audio.Play(TEXT("click"),.4f);return;
        }
        if(A==TEXT("angle"))
        {
            View.Angle=FMath::Clamp(Order.N,0,3);Scene.Orbit=0;
            Audio.Play(TEXT("click"),.4f);return;
        }
        if(A==TEXT("studyspeed"))
        {
            View.StudySpeed=Order.N==50?.5f:1.f;return;
        }
        if(A==TEXT("studyseek") || A==TEXT("studystep"))
        {
            if(View.Study<0 || (View.Pose!=2 && View.Pose!=3))return;
            const float Duration=View.Pose==2?1.4f:1.8f;
            const float Cursor=FMath::Fmod(View.StudyTime,Duration);
            const float To=A==TEXT("studyseek")?FMath::Clamp(BattleTrack::Seconds(Order.N),0.f,Duration-.0001f):
                FMath::Fmod(Cursor+Duration+BattleTrack::Seconds(Order.N,60),Duration);
            View.StudyTime=To;
            View.Still=true;
            return;
        }
        if(A==TEXT("still")){View.Still=!View.Still;return;}
        if(A==TEXT("retry"))
        {
            Fault.Reset();
            if(Ready && Wire.Start(Folder))Send(FOrder(TEXT("home")));
            else Fail(TEXT("请检查解压目录中的棋局文件是否完整。"));
            return;
        }
        if(A==TEXT("panel"))
        {
            View.Panel=Order.Id;View.Page=FMath::Max(0,Order.N);
            Audio.Play(TEXT("click"),.4f);
            return;
        }
        if(A==TEXT("mute"))
        {
            View.Muted=!View.Muted;
            Audio.Update(Phase,View.Muted);
            Options();return;
        }
        if(A==TEXT("fullscreen"))
        {
            if(auto* S=GEngine->GetGameUserSettings())
            {
                View.Fullscreen=!View.Fullscreen;
                S->SetFullscreenMode(View.Fullscreen?EWindowMode::WindowedFullscreen:EWindowMode::Windowed);
                if(!View.Fullscreen)S->SetScreenResolution(FIntPoint(1440,810));
                S->ApplyResolutionSettings(false);
                if(!Isolated){S->ConfirmVideoMode();S->SaveSettings();}
            }
            return;
        }
        if(A==TEXT("quality"))
        {
            View.Quality=(View.Quality+1)%3;Visuals();Options();return;
        }
        if(A==TEXT("pause")){View.Paused=!View.Paused;return;}
        if(A==TEXT("speed"))
        {
            View.Speed=Order.N>0?FMath::Clamp(Order.N*.01f,.25f,3.f):View.Speed==1?1.5f:View.Speed==1.5f?2.f:View.Speed==2?.5f:1.f;
            return;
        }
        if(A==TEXT("focus"))
        {
            if(!Is(TEXT("combat")) || Wire.Busy())return;
            View.Focus=(Order.N==View.Focus || Order.N<0 || Order.N>=Scene.Count())?INDEX_NONE:Order.N;
            Audio.Play(TEXT("click"),.32f);return;
        }
        if(A==TEXT("follow"))
        {
            if(View.Focus!=INDEX_NONE){View.Focus=INDEX_NONE;return;}
            View.Follow=!View.Follow;Options();return;
        }
        if(A==TEXT("cameo"))
        {
            if(View.Quality==0){Notify(TEXT("切到标准或精细可用"));return;}
            View.Cameo=!View.Cameo;
            Options();return;
        }
        if(A==TEXT("battleStep") && Is(TEXT("combat")))
        {
            View.Paused=true;
            const int32 Frame=FMath::RoundToInt(View.Time*60)+Order.N;
            View.Time=FMath::Clamp(BattleTrack::Seconds(Frame,60),0.f,View.Duration);
            Scene.Seek();return;
        }
        if(A==TEXT("seek"))
        {
            View.Time=FMath::Clamp(BattleTrack::Seconds(Order.N),0.f,View.Duration);
            Scene.Seek();return;
        }
        if(A==TEXT("clear")){Clear();return;}
        if(A==TEXT("quit"))
        {
            if(!Surface.GetWorld()->IsPlayInEditor())FPlatformMisc::RequestExit(false);
            return;
        }
        if(Wire.Busy())return;
        View.Panel.Reset();View.Page=0;
        if(A==TEXT("item"))
        {
            if(View.Item==Order.N)View.Item=-1;
            else if(View.Item>=0)Send(FOrder(TEXT("combine"),View.Item,Order.N));
            else View.Item=Order.N;
            View.Selected=-1; Audio.Play(TEXT("click"),.37f);
            return;
        }
        if(A==TEXT("place"))
        {
            const int32 Slot=Order.N;
            if(Slot<0)return;
            if(View.Item>=0)
            {
                if(Scene.Occupied(Slot))Send(FOrder(TEXT("equip"),View.Item,Slot));
                else Notify(TEXT("请选择已有好汉的棋格"));
            }
            else if(View.Selected==Slot)Clear();
            else if(View.Selected>=0)Send(FOrder(TEXT("move"),View.Selected,Slot));
            else if(Scene.Occupied(Slot))
            {
                View.Selected=Slot;Audio.Play(TEXT("click"),.44f);
            }
            return;
        }
        if(A!=TEXT("move")&&A!=TEXT("roll")&&A!=TEXT("buy"))Audio.Play(TEXT("click"),.38f);
        Send(Order);
    }

    FOrder StudyCursor() const
    {
        const bool Strong=View.Pose==3;
        const float Hit=Strong?.77f:.96f*4/7;
        if(FMath::Abs(View.MouseX-116-768*Hit/(Strong?1.8f:1.4f))<=5)return FOrder(TEXT("studyseek"),FMath::RoundToInt(Hit*1000));
        return FOrder(TEXT("studyseek"),FMath::RoundToInt(Clamp01((View.MouseX-116)/768.f)*(View.Pose==2?1400:1800)));
    }
    FOrder AtMouse() const
    {
        const auto Track=[&]()
        {
            return FOrder(TEXT("seek"),FMath::RoundToInt(1000*BattleTrack::Fraction(View.MouseX)*View.Duration),
                          -1,TEXT("scrub"));
        };
        // A press on a diamond is a shortcut. Once dragging, the timeline owns
        // the pointer through release, including when crossing another diamond.
        if(Seeking && (Pressed.Id==TEXT("scrub") || Pressed.Id==TEXT("cue")))
        {
            if(View.MouseX<0 && View.MouseY<0)return Pressed;
            if(Pressed.Id==TEXT("cue") && FMath::Abs(View.MouseX-LastPointer)<4.f)return Pressed;
            return Track();
        }
        for(int32 I=Zones.Num()-1;I>=0;--I)
            if(Zones[I].Contains(View.MouseX,View.MouseY))
            {
                if(Zones[I].Action==TEXT("studyseek"))return StudyCursor();
                if(Zones[I].Action==TEXT("scrub"))return Track();
                return Zones[I];
            }
        if(Is(TEXT("prepare")) && View.Panel.IsEmpty() && View.Study<0)
        {
            const int32 Slot=Scene.SlotAt(View.MouseX,View.MouseY,View.Selected<0);
            if(Slot>=0)return FOrder(TEXT("place"),Slot);
        }
        if(Is(TEXT("combat")) && View.Panel.IsEmpty() && View.Study<0 && View.MouseY>=80 && View.MouseY<805)
        {
            const int32 Index=Scene.ActorAt(View);
            if(Index!=INDEX_NONE || View.Focus!=INDEX_NONE)return FOrder(TEXT("focus"),Index);
        }
        return FOrder();
    }
    void ResetPointer()
    {
        if(Seeking)View.Paused=WasPaused;
        Held=false; DragSlot=-1; Turning=false; Seeking=false; Pressed=FOrder();
    }

    // The viewport still has each mouse event's pixel position here. Polling
    // only at HUD tick loses the origin of a drag completed within one frame.
    void CaptureButton(const FInputKeyEventArgs& InputEvent)
    {
        if(InputEvent.Key!=EKeys::LeftMouseButton || !InputEvent.Viewport)return;
        const bool Down=InputEvent.Event==IE_Pressed || InputEvent.Event==IE_DoubleClick;
        if(!Down && InputEvent.Event!=IE_Released)return;
        FIntPoint Point;
        InputEvent.Viewport->GetMousePos(Point);
        const FIntPoint Extent=InputEvent.Viewport->GetSizeXY();
        const float Scale=FMath::Min(Extent.X/1600.f,Extent.Y/900.f);
        if(Scale<=0)return;
        ButtonEvents.Add({(Point.X-Extent.X*.5f)/Scale+800.f,
                          (Point.Y-Extent.Y*.5f)/Scale+450.f,Down});
    }

    // The pixel under a diamond can be a few milliseconds before the hit.
    // On release only, resolve its nearest physical pixel to the actual event.
    // All other pixels retain the linear scrub, including the wide click area.
    int32 DropTime(int32 Linear) const
    {
        const float Scale=FMath::Max(.01f,FMath::Min(Width/1600.f,Height/900.f));
        float Best=.5001f;
        for(const FZone& Zone:Zones)
        {
            if(Zone.Id!=TEXT("cue") || Zone.M<0)continue;
            const float Distance=FMath::Abs((Zone.X+.5f*Zone.W)-View.MouseX)*Scale;
            if(Distance<Best){Best=Distance;Linear=Zone.M;}
        }
        return Linear;
    }

    void PointerStep(bool Down,bool Up)
    {
        if(Down)
        {
            if(Held)ResetPointer();
            Held=true;
            Pressed=AtMouse();
            Turning=View.Study>=0 && !View.StudyArt && View.Pose!=4 && View.MouseX>50 && View.MouseX<1030 && View.MouseY>100 && View.MouseY<718 && Pressed.Action.IsEmpty();
            LastPointer=View.MouseX;
            if(Pressed.Action==TEXT("place") && View.Item<0 && Scene.Occupied(Pressed.N))DragSlot=Pressed.N;
            if(Pressed.Action==TEXT("studyseek"))Execute(Pressed);
            if(Pressed.Action==TEXT("seek"))
            {
                WasPaused=View.Paused; View.Paused=true;Seeking=true;
                Execute(Pressed);
            }
        }
        if(!Held)return;
        if(Turning && View.MouseX>=0)
        {
            Scene.Orbit=FMath::UnwindRadians(Scene.Orbit+(View.MouseX-LastPointer)*.011f);
            LastPointer=View.MouseX;
        }
        if(Pressed.Action==TEXT("studyseek") && View.MouseX>=0)
        {
            auto Cursor=StudyCursor();
            if(Cursor.N!=Pressed.N){Pressed=Cursor;Execute(Pressed);}
        }
        if(Seeking)
        {
            auto Hit=AtMouse();
            if(Up && Hit.Id==TEXT("scrub"))Hit.N=DropTime(Hit.N);
            if(Hit.Action==TEXT("seek") && (Hit.N!=Pressed.N || Hit.Id!=Pressed.Id)){Pressed=Hit;Execute(Hit);}
        }
        if(Up)
        {
            if(Seeking || Pressed.Action==TEXT("studyseek") || Turning)
            {
                ResetPointer();
                return;
            }
            const auto Hit=AtMouse();
            if(DragSlot>=0 && Hit.Action==TEXT("place") && Hit.N!=DragSlot)
                Execute(FOrder(TEXT("move"),DragSlot,Hit.N));
            // Fighters can run several body widths between press and release.
            else if(Pressed.Action==TEXT("focus") && (Hit.Action==TEXT("focus") || Hit.Action.IsEmpty()))
                Execute(Pressed);
            else if(Pressed.Action==Hit.Action && Pressed.N==Hit.N && Pressed.M==Hit.M && Pressed.Id==Hit.Id)Execute(Hit);
            else if(Pressed.Action.IsEmpty() && Hit.Action.IsEmpty() && Is(TEXT("prepare")))Clear();
            ResetPointer();
        }
    }

    void DispatchButtons()
    {
        TGuardValue<float> X(View.MouseX,View.MouseX);
        TGuardValue<float> Y(View.MouseY,View.MouseY);
        for(const FButtonSample& Event:ButtonEvents)
        {
            View.MouseX=Event.X;
            View.MouseY=Event.Y;
            PointerStep(Event.Down,!Event.Down);
        }
        ButtonEvents.Reset();
    }

    void Input()
    {
        auto Tap=[&](FKey K){return Player->WasInputKeyJustPressed(K);};
        const bool Left=Tap(EKeys::LeftMouseButton) || !ButtonEvents.IsEmpty();
        const bool Right=Tap(EKeys::RightMouseButton);
        if(Left||Right||Tap(EKeys::SpaceBar)||Tap(EKeys::Escape))
        {
            if(Demo)Demo=false;
            if(Tour){Tour=false;Step=0;View.Paused=false;}
        }
        if(!ButtonEvents.IsEmpty())DispatchButtons();
        else if(!MouseHandle.IsValid())
            PointerStep(Left,Player->WasInputKeyJustReleased(EKeys::LeftMouseButton));
        if(Held)
        {
            if(Player->IsInputKeyDown(EKeys::LeftMouseButton))PointerStep(false,false);
            else
            {
                // Losing window focus can release a button outside this
                // viewport. Abandon that drag without dropping or purchasing.
                ResetPointer();
            }
        }
        if(Tap(EKeys::F11))Execute(FOrder(TEXT("fullscreen")));
        if(Tap(EKeys::M))Execute(FOrder(TEXT("mute")));
        if(View.Study>=0)
        {
            if(!View.StudyArt && View.Pose!=4 && View.MouseX>34 && View.MouseX<1080 && View.MouseY>82 && View.MouseY<736)
            {
                const int32 Turns=int32(Tap(EKeys::MouseScrollUp))-int32(Tap(EKeys::MouseScrollDown));
                if(Tap(EKeys::MiddleMouseButton))View.StudyZoom=1;
                else if(Turns)View.StudyZoom=FMath::Clamp(View.StudyZoom+.12f*Turns,1.f,View.Pose==5?1.6f:1.84f);
            }
            if(Right || Tap(EKeys::Escape))Execute(FOrder(TEXT("study")));
            else if(Tap(EKeys::SpaceBar) && !View.StudyArt)View.Still=!View.Still;
            else if(Tap(EKeys::Comma)||Tap(EKeys::Period))Execute(FOrder(TEXT("studystep"),Tap(EKeys::Comma)?-1:1));
            else if(Tap(EKeys::Left)||Tap(EKeys::Right))
            {
                const int32 N=Array(Data,TEXT("heroIds")).Num();
                if(N)Execute(FOrder(TEXT("study"),(View.Study+N+(Tap(EKeys::Left)?-1:1))%N));
            }
            return;
        }
        if(Right||Tap(EKeys::Escape))
        {
            if(!View.Panel.IsEmpty()||View.Item>=0||View.Selected>=0)Clear();
            else if(Is(TEXT("combat")) && View.Focus>=0)Execute(FOrder(TEXT("focus")));
            else if(Is(TEXT("combat")))Execute(FOrder(TEXT("pause")));
            else if(Is(TEXT("home"))||Is(TEXT("prepare")))Execute(FOrder(TEXT("panel"),0,-1,TEXT("settings")));
            return;
        }
        if(View.Panel==TEXT("settings") && Tap(EKeys::C))Execute(FOrder(TEXT("cameo")));
        if(!View.Panel.IsEmpty() || Wire.Busy())return;
        if(Is(TEXT("combat")))
        {
            if(Tap(EKeys::SpaceBar))Execute(FOrder(TEXT("pause")));
            if(Tap(EKeys::F))Execute(FOrder(TEXT("follow")));
            if(Tap(EKeys::C))Execute(FOrder(TEXT("cameo")));
            if(Tap(EKeys::Comma)||Tap(EKeys::Period))Execute(FOrder(TEXT("battleStep"),Tap(EKeys::Comma)?-1:1));
            if(Tap(EKeys::Tab))Execute(FOrder(TEXT("speed")));
            if(Tap(EKeys::Left)||Tap(EKeys::Right))Execute(FOrder(TEXT("seek"),int32(View.Time*1000)+(Tap(EKeys::Left)?-2000:2000)));
            const int32 Steps=int32(Tap(EKeys::MouseScrollUp))-int32(Tap(EKeys::MouseScrollDown));
            if(View.Focus>=0)View.FocusZoom=FMath::Clamp(View.FocusZoom+Steps*.14f,1.42f,2.84f);
            else if(Steps)Scene.Zoom(Steps);
        }
        else if(Is(TEXT("prepare")))
        {
            if(Tap(EKeys::D))Execute(FOrder(TEXT("roll")));
            if(Tap(EKeys::F))Execute(FOrder(TEXT("xp")));
            if(Tap(EKeys::E)&&View.Selected>=0)Execute(FOrder(TEXT("sell"),View.Selected));
            if(Tap(EKeys::Z))Execute(FOrder(TEXT("undo")));
            if(Tap(EKeys::SpaceBar)||Tap(EKeys::Enter))Execute(FOrder(TEXT("start")));
            const FKey Keys[]={EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five};
            for(int32 I=0;I<5;++I)if(Tap(Keys[I]))Execute(FOrder(TEXT("buy"),I));
        }
        else if(Tap(EKeys::SpaceBar)||Tap(EKeys::Enter))
        {
            if(Is(TEXT("story")) && Array(Child(Data,TEXT("story")),TEXT("options")).IsEmpty())Execute(FOrder(TEXT("line")));
            if(Is(TEXT("result")))Execute(FOrder(TEXT("next")));
        }
    }
    void TourStep();
    void ShotStep();
    void BenchStep();
    void RosterStep();
    void FilmStep();
public:
    FSession(AShuihuTable& H,APlayerController* P):Surface(H),Player(P){}
    void Begin()
    {
        Shots=FParse::Param(FCommandLine::Get(),TEXT("JuyiShots"));
        Roster=FParse::Param(FCommandLine::Get(),TEXT("JuyiRoster"));
        Bench=FParse::Param(FCommandLine::Get(),TEXT("JuyiBench"));
        Film=FParse::Param(FCommandLine::Get(),TEXT("JuyiFilm"));
        Proof=Shots||Roster||Bench||Film||FParse::Param(FCommandLine::Get(),TEXT("JuyiProof"));
        Tour=FParse::Param(FCommandLine::Get(),TEXT("JuyiTour"));
        Demo=FParse::Param(FCommandLine::Get(),TEXT("JuyiDemo"));
        Isolated=Proof||Tour||Demo;
        const FString Root=FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir());
        ProofDir=Root/TEXT("Proof");
        if(Isolated)IFileManager::Get().MakeDirectory(*ProofDir,true);
        Folder=Isolated?(ProofDir/TEXT("Run-")+FGuid::NewGuid().ToString()):
            FPaths::ConvertRelativePathToFull(FString(FPlatformProcess::UserSettingsDir())/TEXT("Shuihu/Saved/Rules"));
        // Honour a saved preset. For a new profile, use the full cast on discrete GPUs with room for it.
        if(GRHIGlobals.GpuInfo.DedicatedVideoMemory>=6ull*1024*1024*1024)View.Quality=2;
        if(!Isolated)
        {
            GConfig->GetBool(TEXT("Juyi"),TEXT("Muted"),View.Muted,GGameUserSettingsIni);
            GConfig->GetBool(TEXT("Juyi"),TEXT("Follow"),View.Follow,GGameUserSettingsIni);
            GConfig->GetBool(TEXT("Juyi"),TEXT("Cameo"),View.Cameo,GGameUserSettingsIni);
            GConfig->GetInt(TEXT("Juyi"),TEXT("Quality"),View.Quality,GGameUserSettingsIni);
            View.Quality=FMath::Clamp(View.Quality,0,2);
        }
        if(auto* S=GEngine->GetGameUserSettings())View.Fullscreen=S->GetFullscreenMode()!=EWindowMode::Windowed;
        Player->SetShowMouseCursor(true);
        Player->SetInputMode(FInputModeGameAndUI().SetHideCursorDuringCapture(false).SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock));
        Player->bEnableClickEvents=false;
        if(!Proof)
        {
            MouseViewport=Surface.GetWorld()->GetGameViewport();
            if(MouseViewport.IsValid())
                MouseHandle=MouseViewport->OnInputKey().AddSP(AsShared(),&FSession::CaptureButton);
        }
        if(Player->PlayerCameraManager)Player->PlayerCameraManager->bClientSimulatingViewTarget=true;
        if(!Scene.Init(Surface.GetWorld(),Player)){Fail(TEXT("梁山关卡或材质未能载入，请检查游戏文件。"));return;}
        if(Proof && FParse::Param(FCommandLine::Get(),TEXT("JuyiNoCameo")))View.Cameo=false;
        int32 TestQuality=(Shots||Roster||Film)?2:View.Quality;
        if(Proof)FParse::Value(FCommandLine::Get(),TEXT("JuyiQuality="),TestQuality);
        View.Quality=FMath::Clamp(TestQuality,0,2);
        Visuals();
        Audio.Init(&Surface);
        Ready=true;
        if(!Wire.Start(Folder)){Fail(TEXT("未找到本地棋局进程，请检查安装目录。"));return;}
        Send(FOrder(TEXT("home")));
        RealTime=FPlatformTime::Seconds();
        Trigger=1.2f;
    }
    void End()
    {
        if(MouseViewport.IsValid())MouseViewport->OnInputKey().Remove(MouseHandle);
        Audio.Stop();
        Wire.Stop();
        Scene.Shut();
    }
    void Tick(float Delta)
    {
        const float Dt=Film?1.f/60.f:FMath::Min(.1f,Delta);
        View.Clock+=Dt;
        if(View.Clock>FadeAt)View.Toast.Reset();
        int32 SX=0,SY=0;
        Player->GetViewportSize(SX,SY);
        if(SX>0 && SY>0){Width=SX;Height=SY;}
        const float Scale=FMath::Max(.01f,FMath::Min(Width/1600,Height/900));
        if(Player->GetMousePosition(View.MouseX,View.MouseY))
        {
            View.MouseX=(View.MouseX-Width*.5f)/Scale+800;
            View.MouseY=(View.MouseY-Height*.5f)/Scale+450;
        }
        else View.MouseX=View.MouseY=-2;
        Receive();
        if(!Proof)Input();
        if(Proof || Tour || Demo)View.MouseX=View.MouseY=-2;
        if(!Fault.IsEmpty()||!Ready||!Data)return;
        if(!Film && Is(TEXT("combat")) && !View.Paused && !Wire.Busy())
        {
            View.Time=FMath::Min(View.Duration,View.Time+Dt*View.Speed);
            if(View.Time>=View.Duration && !Proof && !Tour && !Demo)Send(FOrder(TEXT("finish")));
            if(Delta<1.f){Measured++;Seconds+=Delta;Slow=FMath::Max(Slow,Delta);}
        }
        if(!Film && View.Study>=0 && !View.Still && !View.StudyArt)
        {
            if(View.Pose==2 || View.Pose==3)
            {
                const float Period=View.Pose==2?1.4f:1.8f;
                const float Beat=View.Pose==2?.96f*4/7:1.32f*7/12;
                const float Position=FMath::Fmod(View.StudyTime,Period);
                if(Position<Beat && Position+Dt*View.StudySpeed>=Beat)
                    Audio.Play(View.Pose==2?TEXT("blade"):TEXT("cast"),.36f);
            }
            View.StudyTime+=Dt*((View.Pose==2 || View.Pose==3)?View.StudySpeed:1.f);
        }
        if(Bench)BenchStep();
        else if(Film)FilmStep();
        else if(Roster)RosterStep();
        else if(Shots)ShotStep();
        else if(Proof||Tour||Demo)TourStep();
        Audio.Update(Phase,View.Muted || Film);
        Scene.Update(View,Dt,Width,Height,Audio);
    }
    void Paint(UCanvas& SurfaceCanvas)
    {
        FPageCanvas P(Surface,SurfaceCanvas,Zones);
        if(Fault.IsEmpty())
        {
            if(Data)Scene.Paint(P,View);
            FOverlay::Draw(P,Data,View);
            if(Wire.Busy() && View.Clock-StartAt>.17f)
            {
                const float N=FMath::Fmod((View.Clock-StartAt)*.8f,1.f);
                P.Rect(0,0,1600,4,0x354456);
                P.Rect(N*1400,0,200,4,0xffdc86);
            }
        }
        else
        {
            P.Rect(0,0,1600,900,0x061826);
            P.Text(800,344,34,TEXT("绝不认书   ·   水浒卷"),0xffdc8f,1);
            P.Text(800,414,20,Fault,0xece4cc,1);
            P.Rect(706,486,188,55,0xa34531);
            P.Text(800,501,22,TEXT("重新连接"),0xfff4d9,1);
            P.Button(706,486,188,55,TEXT("retry"));
        }
        P.Mask();
    }
};
#include "ShuihuProof.inl"
#include "ShuihuShots.inl"
#include "ShuihuReview.inl"
#include "ShuihuFilm.inl"
}

void AShuihuTable::BeginPlay()
{
    Super::BeginPlay();
    ScriptFont=NewObject<UFont>(this);
    ScriptFont->FontCacheType=EFontCacheType::Runtime;
    ScriptFont->GetMutableInternalCompositeFont()=FCompositeFont(TEXT("Regular"),
        FPaths::ProjectContentDir()/TEXT("Folio/Fonts/Shuihu.ttf"),EFontHinting::Default,EFontLoadingPolicy::LazyLoad);
    PrimaryActorTick.bCanEverTick=true;
    SetActorTickEnabled(true);
    if(PlayerOwner)
    {
        Session=MakeShared<Shuihu::FSession>(*this,PlayerOwner.Get());
        Session->Begin();
    }
}
void AShuihuTable::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if(Session)Session->Tick(DeltaSeconds);
}
void AShuihuTable::DrawHUD()
{
    Super::DrawHUD();
    if(Session&&Canvas)Session->Paint(*Canvas);
}
void AShuihuTable::EndPlay(const EEndPlayReason::Type Reason)
{
    if(Session)Session->End();
    Session.Reset();
    Super::EndPlay(Reason);
}
