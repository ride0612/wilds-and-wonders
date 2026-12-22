#pragma once

#include "CoreMinimal.h"

class AActor;
class UMaterialInterface;

namespace Shuihu
{
    // All inputs come from the simulation clock. A negative action is inactive.
    struct FPose
    {
        float Time = 0, Walk = 0, StridePhase = 0;
        float Attack = -1, Cast = -1, Hit = 0, HitLag = 0, HitSide = 0, HitBack = 0;
        float Dead = -1, Seed = 0, Win = 0;
        float ActionWeight = 1, Chain = 0, Exchange = 0, CutPhase = 0;
        float Turn = 0, Land = 0, Air = 0;
        // Camera-side lift at the neck in the orthographic profile only.
        float Profile = 0;
    };

    struct FEdge
    {
        FVector Guard, Tip;
    };

    class FCast
    {
    public:
        FCast();
        ~FCast();
        FCast(const FCast&) = delete;
        FCast& operator=(const FCast&) = delete;

        bool Init(AActor* Owner, UMaterialInterface* Base, const FString& Id, bool Detailed = false);
        bool IsDetailed() const;
        // A portrait places the animated head, instead of the feet, at World.
        void Update(const FPose& Pose, const FTransform& World, bool bPortrait = false,
                    const FVector& GroundLift = FVector::ZeroVector);
        // Replaces Out with this pose's weapon segments in world space.
        void GetEdges(TArray<FEdge>& Out) const;
        // Evaluate a sub-frame without touching the displayed mesh or pose.
        void SampleEdges(const FPose& Pose, const FTransform& World, TArray<FEdge>& Out) const;
        bool SampleHeels(const FPose& Pose, const FTransform& World, FVector (&Out)[2]) const;
        void SetVisible(bool bVisible);
        void Release();

    private:
        struct FInstance;
        TUniquePtr<FInstance> Instance;
        TUniquePtr<FInstance> Inactive;
    };
}
