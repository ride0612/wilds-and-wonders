// Editors can retain an absolute source path in an Interchange factory UID,
// even when the ordinary import filename is relative. Preserve the portable
// import records of the seven single-file images before saving the project.
#if WITH_EDITOR
#include "CoreMinimal.h"
#include "EditorFramework/AssetImportData.h"
#include "Engine/Texture2D.h"
#include "HAL/IConsoleManager.h"

namespace
{
void RelinkScrolls()
{
    for(const FString Name:{FString(TEXT("court")),FString(TEXT("snow")),FString(TEXT("night")),
                            FString(TEXT("fire")),FString(TEXT("dawn")),FString(TEXT("studio")),FString(TEXT("brocade"))})
    {
        const FString Path=TEXT("/Game/Juyi/")+Name+TEXT(".")+Name;
        UTexture2D* Tex=LoadObject<UTexture2D>(nullptr,*Path);
        if(!Tex || !Tex->AssetImportData || Tex->AssetImportData->GetSourceFileCount()!=1)continue;
        if(Tex->AssetImportData->GetClass()==UAssetImportData::StaticClass())continue;
        const FAssetImportInfo& Current=Tex->AssetImportData->GetSourceData();
        if(!FPaths::IsRelative(Current.SourceFiles[0].RelativeFilename))continue;
        auto* Portable=NewObject<UAssetImportData>(Tex,NAME_None,RF_Transactional);
        Portable->SourceData=Current;
        Tex->Modify();
        Tex->AssetImportData=Portable;
        Tex->MarkPackageDirty();
        UE_LOG(LogTemp,Display,TEXT("SHUIHU | portable source %s"),*Name);
    }
}
FAutoConsoleCommand CmdPortable(TEXT("Shuihu.PortableTextures"),
    TEXT("Preserve only the relative source paths for Shuihu's imported paintings."),
    FConsoleCommandDelegate::CreateStatic(&RelinkScrolls));
}
#endif
