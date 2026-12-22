#pragma once
#include "CoreMinimal.h"

class UAudioComponent;
class USoundWaveProcedural;
class AActor;

namespace Shuihu
{
// Voices own independent queues. Storage stays bounded even when a battle loops.
class FSound
{
    struct FVoice
    {
        UAudioComponent* Player=nullptr;
        USoundWaveProcedural* PCM=nullptr;
        double Until=-1;
        FString Clip;
        int32 Offset=-1;
        float Left=0,Right=0;
    };
    TArray<FVoice> Voices;
    TMap<FString,TArray<uint8>> Bytes;
    TMap<FString,double> Last;
    TArray<int16> Stereo;
    float EffectScale=1;
    FString Score;
    bool Silent=false;
    int32 Index=0;
    const TArray<uint8>& Audio(const FString& Key);
    void QueueEffect(FVoice& V);
    void Start(FVoice& V,const FString& Key,float Gain,float Rate,float BoardX=800.f);
public:
    void Init(AActor* Owner);
    void Update(const FString& Phase,bool Muted);
    void Play(const FString& Key,float Volume=1,float Pitch=1,float BoardX=800.f);
    void Stop();
};
}
