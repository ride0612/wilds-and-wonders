using UnrealBuildTool;
public class ShuihuTarget : TargetRules
{
    public ShuihuTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("Shuihu");
    }
}
