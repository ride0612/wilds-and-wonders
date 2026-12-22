#pragma once
#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "HAL/PlatformProcess.h"
#include "Async/Future.h"

namespace Shuihu
{
using FRecord=TSharedPtr<FJsonObject>;
using FRows=TArray<TSharedPtr<FJsonValue>>;
inline FString Str(const FRecord& R,const TCHAR* K,const FString& F=FString())
{
    FString V;
    return R && R->TryGetStringField(K,V) ? V : F;
}
inline float Num(const FRecord& R,const TCHAR* K,float F=0)
{
    double V;
    return R && R->TryGetNumberField(K,V) ? float(V) : F;
}
inline bool Flag(const FRecord& R,const TCHAR* K,bool F=false)
{
    bool V;
    return R && R->TryGetBoolField(K,V) ? V : F;
}
inline const FRows& Array(const FRecord& R,const TCHAR* K)
{
    static const FRows Empty;
    const FRows* Out;
    return R && R->TryGetArrayField(K,Out) ? *Out : Empty;
}
inline FRecord Child(const FRecord& R,const TCHAR* K)
{
    const FRecord* Out;
    return R && R->TryGetObjectField(K,Out) ? *Out : nullptr;
}
struct FOrder
{
    FString Action;
    int32 N=-1,M=-1;
    FString Id;
    FOrder()=default;
    FOrder(const FString& A,int32 X=-1,int32 Y=-1,const FString& I=FString()):Action(A),N(X),M(Y),Id(I){}
};
struct FZone : FOrder
{
    float X=0,Y=0,W=0,H=0;
    bool Contains(float MX,float MY) const {return MX>=X && MX<X+W && MY>=Y && MY<Y+H;}
};

// One command in flight. Even large 9v9 recordings are decoded off the game thread.
class FWire
{
    FProcHandle Proc;
    void* Read=nullptr;
    void* Write=nullptr;
    void* ErrorRead=nullptr;
    TFuture<FRecord> Pending;
    TAtomic<bool> Closing{false};
    FRecord Receive();
public:
    ~FWire();
    bool Start(const FString& SaveDir);
    bool Send(const FOrder& Command);
    bool Poll(FRecord& Result);
    bool Busy() const {return Pending.IsValid();}
    void Stop();
};
}
