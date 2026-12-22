#pragma once

#include "CoreMinimal.h"

class FJsonObject;

namespace Shuihu
{
struct FPaint;
struct FView;

/** Coordinates and hit rectangles use the same 1600 x 900 reference extent as the board. */
struct FOverlay
{
    static void Draw(FPaint& P, const TSharedPtr<FJsonObject>& Data, const FView& View);
};
}
