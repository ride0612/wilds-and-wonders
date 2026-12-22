#pragma once
#include "CoreMinimal.h"

namespace Shuihu
{
class FBrush;
struct FBody;
struct FEdge;
struct FEvent;

// Add the hero's brushwork to the shared cast, projectile and hit passes.
void Signature(FBrush& Ground,FBrush& Air,const FBody& H,const FBody& Target,
               const FEvent& E,float Now,int32 Quality,bool Crowd);

// Study mode 3 only. Edges are in world space. During the short flight pass
// the caller supplies the release pose in the current turntable orientation.
void StudySignature(FBrush& Ground,FBrush& Air,const FString& Id,float X,float Y,float Size,
                    float Yaw,float Time,int32 Quality,const TArray<FEdge>& Edges);
}
