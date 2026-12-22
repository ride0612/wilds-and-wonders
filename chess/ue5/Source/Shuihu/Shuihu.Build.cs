using UnrealBuildTool;
public class Shuihu : ModuleRules
{
    public Shuihu(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] {
            "Core", "CoreUObject", "Engine", "InputCore", "Json", "ProceduralMeshComponent"
        });
        PrivateDependencyModuleNames.AddRange(new[] {
            "ApplicationCore", "Slate", "SlateCore", "RenderCore", "RHI", "ImageWrapper", "AudioMixer"
        });
    }
}
