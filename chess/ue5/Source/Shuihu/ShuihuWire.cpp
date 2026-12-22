#include "ShuihuWire.h"
#include "Async/Async.h"
#include "Serialization/JsonSerializer.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "HAL/FileManager.h"
#include "Misc/Paths.h"

namespace Shuihu
{
FWire::~FWire() { Stop(); }

bool FWire::Start(const FString& SaveDir)
{
    Stop();
    Closing.Store(false);
    const auto Root=FPaths::ConvertRelativePathToFull(FPaths::ProjectContentDir()/TEXT("Folio"));
    const FString Exe=Root/TEXT("Runtime/node.exe");
    const FString Script=Root/TEXT("Rules/server.cjs");
    if(!IFileManager::Get().FileExists(*Exe)||!IFileManager::Get().FileExists(*Script))return false;
    IFileManager::Get().MakeDirectory(*SaveDir,true);
    void *ChildOutput=nullptr,*ChildInput=nullptr,*ChildError=nullptr;
    if(FPlatformProcess::CreatePipe(Read,ChildOutput) &&
       FPlatformProcess::CreatePipe(ChildInput,Write,true) &&
       FPlatformProcess::CreatePipe(ErrorRead,ChildError))
    {
        const FString Args=FString::Printf(TEXT("--no-warnings \"%s\" \"%s\""),*Script,*SaveDir);
        uint32 Id=0;
        Proc=FPlatformProcess::CreateProc(*Exe,*Args,false,true,true,&Id,0,*Root,ChildOutput,ChildInput,ChildError);
    }
    FPlatformProcess::ClosePipe(ChildInput,ChildOutput);
    FPlatformProcess::ClosePipe(nullptr,ChildError);
    return Proc.IsValid();
}

bool FWire::Send(const FOrder& Order)
{
    if(!Proc.IsValid() || Busy() || !FPlatformProcess::IsProcRunning(Proc))return false;
    const auto Data=MakeShared<FJsonObject>();
    Data->SetStringField(TEXT("action"),Order.Action);
    Data->SetNumberField(TEXT("n"),Order.N);
    Data->SetNumberField(TEXT("m"),Order.M);
    Data->SetStringField(TEXT("id"),Order.Id);
    FString Txt;
    auto Writer=TJsonWriterFactory<TCHAR,TCondensedJsonPrintPolicy<TCHAR>>::Create(&Txt);
    if(!FJsonSerializer::Serialize(Data,Writer))return false;
    Txt.AppendChar('\n');
    FTCHARToUTF8 Bytes(*Txt);
    int32 NumWritten=0;
    if(!FPlatformProcess::WritePipe(Write,reinterpret_cast<const uint8*>(Bytes.Get()),Bytes.Length(),&NumWritten)
        || NumWritten!=Bytes.Length())return false;
    Pending=Async(EAsyncExecution::Thread,[this](){return Receive();});
    return true;
}

FRecord FWire::Receive()
{
    FString Line;
    const double End=FPlatformTime::Seconds()+25;
    while(!Closing.Load() && FPlatformTime::Seconds()<End && Line.Len()<=24*1024*1024)
    {
        const auto Chunk=FPlatformProcess::ReadPipe(Read);
        if(Chunk.IsEmpty())
        {
            const auto Errors=FPlatformProcess::ReadPipe(ErrorRead);
            if(!Errors.IsEmpty())UE_LOG(LogTemp,Warning,TEXT("Folio helper: %s"),*Errors);
            if(!FPlatformProcess::IsProcRunning(Proc))break;
            FPlatformProcess::SleepNoStats(.001f);
            continue;
        }
        Line+=Chunk;
        if(Chunk.Contains(TEXT("\n")))
        {
            FRecord R;
            auto Reader=TJsonReaderFactory<>::Create(Line);
            if(FJsonSerializer::Deserialize(Reader,R) && R)return R;
            UE_LOG(LogTemp,Warning,TEXT("Shuihu invalid reply: %s"),*Reader->GetErrorMessage());
            break;
        }
    }
    return nullptr;
}

bool FWire::Poll(FRecord& Result)
{
    if(!Busy() || !Pending.IsReady())return false;
    Result=Pending.Get();
    Pending=TFuture<FRecord>();
    return true;
}

void FWire::Stop()
{
    if(Busy())
    {
        Closing.Store(true);
        Pending.Wait();
        Pending=TFuture<FRecord>();
    }
    FPlatformProcess::ClosePipe(nullptr,Write);
    Write=nullptr;
    if(Proc.IsValid())
    {
        const double End=FPlatformTime::Seconds()+1.25;
        while(FPlatformProcess::IsProcRunning(Proc) && FPlatformTime::Seconds()<End)
        {
            FPlatformProcess::ReadPipe(Read);
            FPlatformProcess::SleepNoStats(.003f);
        }
        if(FPlatformProcess::IsProcRunning(Proc))FPlatformProcess::TerminateProc(Proc);
        FPlatformProcess::CloseProc(Proc);
        Proc.Reset();
    }
    FPlatformProcess::ClosePipe(Read,nullptr);
    FPlatformProcess::ClosePipe(ErrorRead,nullptr);
    Read=ErrorRead=nullptr;
}
}
