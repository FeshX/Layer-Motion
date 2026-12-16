using System;
using UnityEngine;
using UnityEditor;
using Rigby2D.Unity;
using System.Linq;
[InitializeOnLoad]
public static class PlaybackCheck {
    const string Flag = "LayerMotion.PlaybackTest";
    static RigbySkeleton[] actors;
    static Vector3[][] initial;
    static float start;
    static double deadline;
    static bool errors;
    static PlaybackCheck(){
        EditorApplication.playModeStateChanged += Change;
    }
    public static void Run(){
        SessionState.SetInt("lm_exit",2);
        SessionState.SetBool(Flag,true);
        EditorApplication.EnterPlaymode();
    }
    static void Change(PlayModeStateChange mode){
        if(!SessionState.GetBool(Flag,false))return;
        if(mode==PlayModeStateChange.EnteredPlayMode){
            try{
                actors = new[]{"puppet","turn"}.Select(name=>{
                    var prefab=AssetDatabase.LoadAssetAtPath<GameObject>("Assets/Anger/"+name+".prefab");
                    var rig=UnityEngine.Object.Instantiate(prefab).GetComponent<RigbySkeleton>();
                    if(!rig.SkeletonAsset || rig.Data==null || string.IsNullOrEmpty(rig.CurrentAnimation())) throw new Exception("Prefab lost animation "+name);
                    return rig;
                }).ToArray();
                initial=actors.Select(r=>r.GetComponent<MeshFilter>().sharedMesh.vertices).ToArray();
                start=Time.time;
                deadline=EditorApplication.timeSinceStartup+25;
                EditorApplication.update+=Tick;
            }catch(Exception ex){Debug.LogError(ex);EditorApplication.Exit(1);}
        }else if(mode==PlayModeStateChange.EnteredEditMode){
            SessionState.SetBool(Flag,false);
            EditorApplication.Exit(SessionState.GetInt("lm_exit",2));
        }
    }
    static void Tick(){
        if(Time.time-start<0.78f && EditorApplication.timeSinceStartup<deadline)return;
        EditorApplication.update-=Tick;
        for(int i=0;i<actors.Length;i++){
            var rig=actors[i];
            var current=rig.GetComponent<MeshFilter>().sharedMesh.vertices;
            var moved=current.Zip(initial[i],(x,y)=>(x-y).magnitude).DefaultIfEmpty(0).Max();
            Debug.Log("PLAYCHECK "+rig.CurrentAnimation()+" vertices="+current.Length+" motion="+moved+" after="+(Time.time-start));
            if (float.IsNaN(moved) || float.IsInfinity(moved) || moved<0.02f || current.Length!=initial[i].Length) errors=true;
        }
        SessionState.SetInt("lm_exit",errors?1:0);
        EditorApplication.ExitPlaymode();
    }
}
