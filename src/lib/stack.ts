/**
 * 确认本轮安装的通用库可被 TypeScript 正确解析。
 * 本文件仅做类型与模块引用，不启动摄像头，也不创建烟花场景。
 */
export * as THREE from 'three'
export { BatchedRenderer, ParticleSystem } from 'three.quarks'
export { EffectComposer, BloomEffect } from 'postprocessing'
export { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
export { Howl } from 'howler'
export { default as gsap } from 'gsap'
