#pragma once

#include "ShuihuCast.h"

namespace Shuihu
{
    class FTrail
    {
    public:
        FTrail();
        ~FTrail();
        FTrail(const FTrail&) = delete;
        FTrail& operator=(const FTrail&) = delete;

        void Init(AActor* Owner, UMaterialInterface* Brush);
        // Supply actor samples in increasing simulation time, including any
        // sub-frame samples. Draw once after collecting all visible actors.
        void Sample(const FString& UID, const TArray<FEdge>& Edges, const FPose& Pose,
                    uint32 RGB, int32 Side, const FString& Id);
        void Draw(float Seconds, int32 Quality);
        void Clear();
        void Release();

    private:
        struct FBatch;
        TUniquePtr<FBatch> Batch;
    };
}
