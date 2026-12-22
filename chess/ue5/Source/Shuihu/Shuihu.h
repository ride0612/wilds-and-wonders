#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "Shuihu.generated.h"

namespace Shuihu { class FSession; }

UCLASS()
class AShuihuMode final : public AGameModeBase
{
    GENERATED_BODY()
public:
    AShuihuMode();
};

UCLASS()
class AShuihuTable final : public AHUD
{
    GENERATED_BODY()
public:
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void DrawHUD() override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    UPROPERTY(Transient) TObjectPtr<UFont> ScriptFont;
    UTexture2D* Artwork(const FString& Key);
    UPROPERTY(Transient) TMap<FString, TObjectPtr<UTexture2D>> Pictures;
private:
    TSharedPtr<Shuihu::FSession> Session;
};
