#include "ShuihuSound.h"
#include "Components/AudioComponent.h"
#include "Sound/AudioSettings.h"
#include "Sound/SoundWaveProcedural.h"
#include "GameFramework/Actor.h"
#include "Misc/FileHelper.h"

namespace Shuihu
{
// 24 kHz mono on disk. Keep one shared conversion block on the game thread.
static constexpr int32 EffectFrames=8192;

const TArray<uint8>& FSound::Audio(const FString& Key)
{
    if(const auto* Ready=Bytes.Find(Key))return *Ready;
    auto& Data=Bytes.Add(Key);
    FFileHelper::LoadFileToArray(Data,*(FPaths::ProjectContentDir()/TEXT("Folio/Audio")/(Key+TEXT(".pcm"))));
    return Data;
}

void FSound::Init(AActor* Owner)
{
    if(!Owner || !Owner->GetWorld() || !Owner->GetWorld()->AllowAudioPlayback())return;
    Stereo.SetNumUninitialized(2*EffectFrames);
    // Match the engine's mono upmix level at the centre of the board. Music
    // stays mono and never goes through the short-effect conversion buffer.
    const auto Method=GetDefault<UAudioSettings>()->MonoChannelUpmixMethod;
    EffectScale=Method==EMonoChannelUpmixMethod::Linear?FMath::Sqrt(.5f):
        Method==EMonoChannelUpmixMethod::FullVolume?FMath::Sqrt(2.f):1.f;
    Voices.SetNum(17);
    for(auto& V:Voices)
    {
        V.Player=NewObject<UAudioComponent>(Owner);
        Owner->AddInstanceComponent(V.Player);
        V.Player->bAutoActivate=false;
        V.Player->bAutoDestroy=false;
        V.Player->bIsUISound=true;
        V.Player->bAllowSpatialization=false;
        V.Player->RegisterComponent();
        V.PCM=NewObject<USoundWaveProcedural>(V.Player);
        V.PCM->NumChannels=(&V==Voices.GetData())?1:2;
        V.PCM->SetSampleRate(24000);
        V.PCM->Duration=INDEFINITELY_LOOPING_DURATION;
        V.PCM->bLooping=false;
        V.PCM->bProcedural=true;
        V.Player->SetSound(V.PCM);
    }
}

void FSound::QueueEffect(FVoice& V)
{
    const auto& Data=Bytes.FindChecked(V.Clip);
    const int32 Count=FMath::Min(EffectFrames,(Data.Num()-V.Offset)/2);
    const uint8* Input=Data.GetData()+V.Offset;
    for(int32 I=0;I<Count;++I)
    {
        int16 Sample;
        FMemory::Memcpy(&Sample,Input+2*I,2);
        Stereo[2*I]=int16(FMath::RoundToInt(Sample*V.Left));
        Stereo[2*I+1]=int16(FMath::RoundToInt(Sample*V.Right));
    }
    // QueueAudio copies the block into this voice's own FIFO.
    V.PCM->QueueAudio(reinterpret_cast<const uint8*>(Stereo.GetData()),Count*4);
    V.Offset+=Count*2;
    if(V.Offset==Data.Num())V.Offset=-1;
}

void FSound::Start(FVoice& V,const FString& Key,float Gain,float Rate,float BoardX)
{
    const auto& Data=Audio(Key);
    if(!Data.Num() || Data.Num()%2)return;
    V.Player->Stop();
    V.PCM->ResetAudio();
    if(V.PCM->NumChannels==1)V.PCM->QueueAudio(Data.GetData(),Data.Num());
    else
    {
        // Equal power, with both ears audible even at either board edge.
        const float Pan=FMath::IsFinite(BoardX)?FMath::Clamp((BoardX-800.f)/800.f,-1.f,1.f)*.68f:0.f;
        V.Left=FMath::Sqrt(.5f*(1.f-Pan));
        V.Right=FMath::Sqrt(.5f*(1.f+Pan));
        V.Clip=Key;
        V.Offset=0;
        QueueEffect(V);
        Gain*=EffectScale;
    }
    V.Player->SetVolumeMultiplier(Gain);
    V.Player->SetPitchMultiplier(Rate);
    V.Player->Play();
    V.Until=FPlatformTime::Seconds()+Data.Num()/(48000.*Rate)+.09;
}

void FSound::Update(const FString& Phase,bool Muted)
{
    if(!Voices.Num())return;
    if(Silent!=Muted){Silent=Muted;Stop();}
    if(Silent)return;
    const double Now=FPlatformTime::Seconds();
    for(int32 i=1;i<Voices.Num();++i)
    {
        auto& V=Voices[i];
        if(V.Until>=0 && V.Until<Now)
        {
            V.Player->Stop();
            V.Until=-1;
            V.Offset=-1;
        }
        else if(V.Offset>=0 && V.PCM->GetAvailableAudioByteCount()<EffectFrames*2)
            QueueEffect(V);
    }
    const FString Track=Phase==TEXT("combat")?TEXT("combat"):
        Phase==TEXT("home")||Phase==TEXT("story")||Phase==TEXT("end")?TEXT("menu"):TEXT("prepare");
    FVoice& Music=Voices[0];
    if(Track!=Score)
    {
        Score=Track;
        Start(Music,Score,.42f,1.f);
    }
    else if(Music.PCM->GetAvailableAudioByteCount()<24000)
    {
        const auto& TrackData=Audio(Score);
        if(TrackData.Num())Music.PCM->QueueAudio(TrackData.GetData(),TrackData.Num());
    }
}
void FSound::Play(const FString& Key,float Volume,float Pitch,float BoardX)
{
    if(Silent||Voices.Num()<2)return;
    const double Now=FPlatformTime::Seconds();
    double& At=Last.FindOrAdd(Key);
    if(Now-At<.062)return;
    At=Now;
    Index=1+Index%(Voices.Num()-1);
    Start(Voices[Index],Key,FMath::Clamp(Volume,0.f,1.f),FMath::Clamp(Pitch,.78f,1.45f),BoardX);
}
void FSound::Stop()
{
    Score.Reset();
    for(auto& V:Voices)
    {
        if(IsValid(V.Player)){V.Player->Stop();V.Until=-1;V.Offset=-1;}
    }
}
}
