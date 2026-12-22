#pragma once

#include "CoreMinimal.h"

class AActor;
class UMaterialInterface;

namespace Shuihu
{
class FStudy
{
public:
    FStudy();
    ~FStudy();
    FStudy(const FStudy&) = delete;
    FStudy& operator=(const FStudy&) = delete;

    void Init(AActor* Owner, UMaterialInterface* Ink, UMaterialInterface* Brush, UMaterialInterface* Spark);
    bool Show(const FString& Id);
    // Mode: idle, run, strike, skill, three views. Angle: front, side, back, orbit.
    void Tick(float Time, int32 Mode, int32 Angle, float Orbit, int32 Quality);
    void Hide();
    void Release();

private:
    struct FDisplay;
    TUniquePtr<FDisplay> Display;
};
}
