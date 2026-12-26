using UnityEngine;
using UnityEditor;
using System.IO;
using Rigby2D.Unity;
public static class RenderCheck
{
    public static void Run()
    {
        AssetDatabase.Refresh();
        var cameraObject = new GameObject("Test camera");
        var cam = cameraObject.AddComponent<Camera>();
        cam.enabled = false;
        cam.orthographic = true;
        cam.transform.position = new Vector3(0,0,-10);
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.backgroundColor = Color.magenta;
        cam.allowHDR = false;
        const int w=1448,h=1086;
        var target = new RenderTexture(w,h,24,RenderTextureFormat.ARGB32);
        target.Create();
        cam.targetTexture = target;
        cam.aspect = (float)w/h;
        var tex = new Texture2D(w,h,TextureFormat.RGB24,false);
        foreach(var id in new[] {"puppet","turn"}){
            var root = "Assets/Anger/" + id;
            var asset = AssetDatabase.LoadAssetAtPath<RigbySkeletonAsset>(root + ".atlas");
            if (!asset || asset.Pages.Count != 1 || asset.Pages[0] == null || asset.Data == null)
                throw new System.Exception("Asset not loaded " + id);
            var clip = id == "puppet" ? "glare" : "parallax";
            var obj=new GameObject(id);
            var rig=obj.AddComponent<RigbySkeleton>();
            rig.SkeletonAsset=asset;
            var serialized=new SerializedObject(rig);
            serialized.FindProperty("animationName").stringValue=clip;
            serialized.FindProperty("previewInEditMode").boolValue=true;
            serialized.ApplyModifiedPropertiesWithoutUndo();
            rig.UpdateWhenInvisible=true;
            if (!rig.Play(clip,true,0)) throw new System.Exception("Missing animation " + clip);
            cam.orthographicSize=h/(2f*asset.PixelsPerUnit);
            rig.Advance(0);
            PrefabUtility.SaveAsPrefabAsset(obj,root+".prefab");
            var folder=Path.GetFullPath("Library/LayerMotion/"+id);
            Directory.CreateDirectory(folder);
            Debug.Log("RENDER "+id+" ppu="+asset.PixelsPerUnit+" vertices="+obj.GetComponent<MeshFilter>().sharedMesh.vertexCount);
            bool preview=System.Environment.GetEnvironmentVariable("LM_DRAFT")=="1";
            for(int f=0;f<120;f++){
                if(f>0)rig.Advance(1f/30);
                if(preview && f%10!=0 && f!=15 && f!=34 && f!=76 && f!=87) continue;
                cam.Render();
                RenderTexture.active=target;
                tex.ReadPixels(new Rect(0,0,w,h),0,0,false);
                tex.Apply(false);
                RenderTexture.active=null;
                var path=Path.Combine(folder,f.ToString("D3")+".png");
                File.WriteAllBytes(path,tex.EncodeToPNG());
            }
            Object.DestroyImmediate(obj);
            Debug.Log("RENDER DONE "+id);
        }
        cam.targetTexture=null;
        target.Release();
        Object.DestroyImmediate(target);
        Object.DestroyImmediate(tex);
        Object.DestroyImmediate(cameraObject);
        AssetDatabase.SaveAssets();
    }
}
