import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectWebGL2Capabilities} from '../src/emergence/webgl2-capabilities.js';

test('capability probe rejects non-WebGL2 contexts without throwing',()=>{
  assert.deepEqual(inspectWebGL2Capabilities({}),{
    webgl2:false,floatColorBuffer:false,rgba32fFramebuffer:false,
    gpuResidentSimulation:false,maxTextureSize:0,maxEntitySlots:0
  });
});

test('capability probe verifies RGBA32F framebuffer completeness and restores bindings',()=>{
  const calls=[];
  const gl={
    texStorage2D(){}, MAX_TEXTURE_SIZE:1, FRAMEBUFFER_BINDING:2,
    TEXTURE_BINDING_2D:3, MAX_VERTEX_TEXTURE_IMAGE_UNITS:4,
    MAX_DRAW_BUFFERS:5, MAX_VIEWPORT_DIMS:6, TEXTURE_2D:7,
    TEXTURE_MIN_FILTER:8,TEXTURE_MAG_FILTER:9,NEAREST:10,RGBA32F:11,
    RGBA:12,FLOAT:13,FRAMEBUFFER:14,COLOR_ATTACHMENT0:15,
    FRAMEBUFFER_COMPLETE:16,
    getExtension:name=>name==='EXT_color_buffer_float'?{}:null,
    getParameter:key=>({1:4096,2:'old-framebuffer',3:'old-texture',4:16,5:4,6:[4096,4096]})[key],
    createTexture:()=> 'probe-texture',createFramebuffer:()=> 'probe-framebuffer',
    bindTexture:(...a)=>calls.push(['bindTexture',...a]),
    texParameteri(){},texImage2D(){},
    bindFramebuffer:(...a)=>calls.push(['bindFramebuffer',...a]),
    framebufferTexture2D(){},checkFramebufferStatus:()=>16,
    deleteFramebuffer(){},deleteTexture(){}
  };
  const result=inspectWebGL2Capabilities(gl);
  assert.equal(result.rgba32fFramebuffer,true);
  assert.equal(result.gpuResidentSimulation,true);
  assert.equal(result.maxEntitySlots,16777216);
  assert.deepEqual(calls.slice(-2),[
    ['bindFramebuffer',14,'old-framebuffer'],
    ['bindTexture',7,'old-texture']
  ]);
});
