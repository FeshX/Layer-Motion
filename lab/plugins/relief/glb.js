// Static, unlit glTF 2.0. Y points up, dimensions normalized to 1.7 m.
function saveModel(parts,name,cx,height){
  const model={
    asset:{version:'2.0',generator:'See Through Studio'},
    scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],accessors:[],
    materials:[],images:[],textures:[],bufferViews:[],buffers:[],
    extensionsUsed:['KHR_materials_unlit']
  };
  const chunks=[];
  let size=0;
  function block(data){
    const i=model.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.byteLength})-1;
    const pad=(4-data.byteLength%4)%4;
    chunks.push(data,new Uint8Array(pad));size+=data.byteLength+pad;
    return i;
  }
  function accessor(data,n){
    const spec={bufferView:block(data),componentType:n===1?5123:5126,count:data.length/n,type:['','SCALAR','VEC2','VEC3'][n]};
    model.bufferViews[spec.bufferView].target=n===1?34963:34962;
    if(n===3){
      spec.min=[Infinity,Infinity,Infinity];spec.max=spec.min.map(v=>-v);
      data.forEach((v,k)=>{const i=k%3;spec.min[i]=Math.min(v,spec.min[i]);spec.max[i]=Math.max(v,spec.max[i])});
    }
    return model.accessors.push(spec)-1;
  }
  for(const part of parts){
    if(part.role.startsWith('eye_closed_'))continue;
    const index=model.nodes.length;
    const xyz=Float32Array.from(part.rest,(v,k)=>(k%3===0?v-cx:k%3===1?height-v:v)*1.7/height);
    const attributes={POSITION:accessor(xyz,3),TEXCOORD_0:accessor(new Float32Array(part.uv),2)};
    const texture=Uint8Array.from(atob(part.png),c=>c.charCodeAt(0));
    model.images.push({bufferView:block(texture),mimeType:'image/png'});
    model.textures.push({source:index});
    model.materials.push({doubleSided:true,alphaMode:'BLEND',extensions:{KHR_materials_unlit:{}},
      pbrMetallicRoughness:{baseColorTexture:{index},metallicFactor:0,roughnessFactor:1}});
    model.meshes.push({primitives:[{attributes,indices:accessor(part.faces,1),material:index}]});
    model.nodes.push({mesh:index,name:part.role});model.scenes[0].nodes.push(index);
  }
  model.buffers.push({byteLength:size});
  const text=new TextEncoder().encode(JSON.stringify(model));
  const json=new Uint8Array(Math.ceil(text.length/4)*4).fill(32);
  json.set(text);
  const header=new Uint32Array([0x46546c67,2,28+json.length+size,json.length,0x4e4f534a]);
  const blob=new Blob([header,json,new Uint32Array([size,0x004e4942]),...chunks],{type:'model/gltf-binary'});
  const link=document.createElement('a');
  link.download=name+'-relief.glb';link.href=URL.createObjectURL(blob);link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
