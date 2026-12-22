using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using System.IO;
using UnityEditor.Build;

namespace Acre.Editor
{
    sealed class SurfaceImport : AssetPostprocessor
    {
        void OnPreprocessAudio(){
            const string folder="Assets/Resources/Baked/Score/";
            if(!assetPath.StartsWith(folder))return;
            var name=Path.GetFileNameWithoutExtension(assetPath);
            bool bed=name.StartsWith("theme-")||name=="wind"||name=="sea";
            var audio=(AudioImporter)assetImporter;
            var settings=audio.defaultSampleSettings;
            settings.loadType=bed?AudioClipLoadType.CompressedInMemory:AudioClipLoadType.DecompressOnLoad;
            settings.compressionFormat=AudioCompressionFormat.Vorbis;
            settings.quality=bed?.78f:.69f;
            settings.sampleRateSetting=AudioSampleRateSetting.PreserveSampleRate;
            audio.defaultSampleSettings=settings;
            audio.forceToMono=false;
        }
        void OnPreprocessTexture()
        {
            if (!assetPath.StartsWith("Assets/Resources/Baked/")) return;
            var t=(TextureImporter)assetImporter;
            if(assetPath=="Assets/Resources/Baked/Icons/crest.png"||assetPath=="Assets/Resources/Baked/Icons/wordmark.png"){
                t.textureCompression=TextureImporterCompression.Uncompressed;
                t.npotScale=TextureImporterNPOTScale.None;
                t.alphaIsTransparency=true;
                t.wrapMode=TextureWrapMode.Clamp;
                return;
            }
            if(assetPath.Contains("_nor_gl_")) t.textureType=TextureImporterType.NormalMap;
            t.anisoLevel=8;
        }
    }

    public static class VillageBuild
    {
        const string ScenePath="Assets/Kingsbridge.unity";
        [MenuItem("Axe and Acre/Prepare village")]
        public static void Prepare()
        {
            if (!File.Exists(ScenePath))
            {
                var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
                EditorSceneManager.SaveScene(scene,ScenePath);
            }
            EditorBuildSettings.scenes=new[]{new EditorBuildSettingsScene(ScenePath,true)};
            PlayerSettings.SetArchitecture(UnityEditor.Build.NamedBuildTarget.Standalone,1);
            AssetDatabase.SaveAssets();
        }
        [MenuItem("Axe and Acre/Build for Mac")]
        public static void Mac()
        {
            Prepare();
            var previous=PlayerSettings.GetIcons(NamedBuildTarget.Unknown,IconKind.Application);
            var crest=AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Resources/Baked/Icons/crest.png");
            try{
                PlayerSettings.SetIcons(NamedBuildTarget.Unknown,new[]{crest},IconKind.Application);
                var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                scenes=new[]{ScenePath}, target=BuildTarget.StandaloneOSX,
                locationPathName="Build/Axe & Acre.app", options=BuildOptions.None
            });
                if(result.summary.result!=BuildResult.Succeeded) throw new System.Exception("Player build failed");
            }finally{
                PlayerSettings.SetIcons(NamedBuildTarget.Unknown,previous,IconKind.Application);
            }
        }
    }
}
