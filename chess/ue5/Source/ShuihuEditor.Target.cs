using UnrealBuildTool;
public class ShuihuEditorTarget : TargetRules
{
    public ShuihuEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("Shuihu");
    }
}
