import {build as bundle} from 'esbuild'
import {build} from 'vite'
import {mkdir,readFile,copyFile,readdir,writeFile} from 'node:fs/promises'
import {extname} from 'node:path'
await build({build:{outDir:'.web',emptyOutDir:true}})
const types={'.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.html':'text/html;charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp'}
const assets={}
for(const name of await readdir('.web',{recursive:true,withFileTypes:true})){
 if(!name.isFile())continue
 const path=(name.parentPath+'/'+name.name).replaceAll('\\','/')
 const ext=extname(path)
 if(!types[ext])throw Error('Unexpected file '+path)
 const binary=ext==='.webp'
 assets[path.slice(path.lastIndexOf('.web/')+4)]=[types[ext],await readFile(path,binary?'base64':'utf8'),binary]
}
if (!assets['/index.html']||!assets['/mark.svg']) throw Error('Missing Vue files')
await mkdir('dist/.openai',{recursive:true})
await copyFile('.openai/hosting.json','dist/.openai/hosting.json').catch(async error=>{ if(error.code!=='ENOENT') throw error
  await copyFile('hosting.example.json','dist/.openai/hosting.json')
})
await bundle({
 entryPoints:['worker/index.mjs'],bundle:true,minify:true,outfile:'dist/server/index.js',
 format:'esm',platform:'browser',target:'es2022',loader:{'.html':'text'},
 plugins:[{name:'assets',setup(builder){
  builder.onResolve({filter:/^gallery:assets$/},()=>({path:'files',namespace:'album'}))
  builder.onLoad({filter:/.*/,namespace:'album'},()=>({contents:JSON.stringify(assets),loader:'json'}))
 }}]
})
console.log('Packaged '+Object.keys(assets).length+' gallery assets')
