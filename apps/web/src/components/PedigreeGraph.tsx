import {useCallback,useMemo,useState} from 'react';
import {ReactFlow,Background,Controls,MarkerType,Position,Handle,type Node,type Edge,type NodeProps} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './PedigreePatch.css';
import './PedigreeVisualFix.css';
import dagre from '@dagrejs/dagre';
import {useQuery} from '@tanstack/react-query';
import {ArrowLeftRight,ArrowDownUp,ChevronsRight,Minus,Plus,ExternalLink,X,Info} from 'lucide-react';
import {Link} from 'react-router-dom';
import {get,photoUrl,type BirdDetail,type PedigreeNode,type PedigreeResponse} from '../lib/api';
import {Loading,ErrorBlock} from './Common';
import {BirdArtwork} from './BirdArtwork';

type CustomData={bird:PedigreeNode;repeated:boolean;direction:'LR'|'TB';onSelect:(id:string)=>void};
type MoreData={direction:'LR'|'TB';onExpand:()=>void};
function BirdTreeNode({data}:NodeProps){
 const {bird,repeated,direction,onSelect}=data as unknown as CustomData;
 return <div className={`ped-node ${bird.sex==='MALE'?'ped-node-male':bird.sex==='FEMALE'?'ped-node-female':''} ${bird.generation===0?'ped-node-root':''}`}>
 <Handle type="target" position={direction==='LR'?Position.Left:Position.Top} style={{opacity:0}} isConnectable={false}/>
 <div className="ped-node-heading"><span>{bird.generation===0?'SELECTED BIRD':bird.sex==='MALE'?'SIRE LINE':bird.sex==='FEMALE'?'DAM LINE':'ANCESTOR'}</span>{repeated&&<span className="ped-repeat">REPEATED</span>}</div>
 <div className="ped-node-content">
  <div className="ped-node-image"><BirdArtwork bird={bird} showLabel /></div>
  <div className="ped-node-identity"><strong title={bird.name}>{bird.name}</strong><small>{bird.ringNumber}</small><span className="ped-sex">{bird.sex==='MALE'?'♂ Male':bird.sex==='FEMALE'?'♀ Female':'Sex unknown'}</span></div>
 </div>
 <div className="ped-node-details"><span><b>Color</b> {bird.color||'Unverified'}</span><span><b>Origin</b> {bird.region||bird.country||'Not recorded'}</span></div>
 <button className="ped-node-footer nodrag nopan" onClick={()=>onSelect(bird.id)}><Info size={12}/> More details <ExternalLink size={12}/></button>
 <Handle type="source" position={direction==='LR'?Position.Right:Position.Bottom} style={{opacity:0}} isConnectable={false}/>
 </div>;
}
function MoreNode({data}:NodeProps){const {direction,onExpand}=data as unknown as MoreData;return <div className="more-node"><Handle type="target" position={direction==='LR'?Position.Left:Position.Top} style={{opacity:0}} isConnectable={false}/><button title="Expand one more generation" onClick={onExpand} className="nodrag nopan"><Plus size={17}/> More</button></div>}
const nodeTypes={bird:BirdTreeNode,more:MoreNode};
function layoutTree(nodes:Node[],edges:Edge[],direction:'LR'|'TB'){
 const graph=new dagre.graphlib.Graph();graph.setDefaultEdgeLabel(()=>({}));graph.setGraph({rankdir:direction,nodesep:32,ranksep:85,marginx:40,marginy:40,ranker:'tight-tree'});
 nodes.forEach(n=>graph.setNode(n.id,{width:n.type==='bird'?398:100,height:n.type==='bird'?274:50}));
 edges.forEach(e=>graph.setEdge(e.source,e.target));
 dagre.layout(graph);
 return nodes.map(n=>{const pos=graph.node(n.id);return {...n,position:{x:pos.x-(n.type==='bird'?398:100)/2,y:pos.y-(n.type==='bird'?274:50)/2}}});
}
export default function PedigreeGraph({id}:{id:string}){
 const [depth,setDepth]=useState(4);const [manualDirection,setDirection]=useState<'LR'|'TB'|null>(null);const direction=manualDirection??(depth>5?'TB':'LR');
 const [selected,setSelected]=useState<string|null>(null);
 const {data,error,isLoading}=useQuery({queryKey:['pedigree',id,depth],queryFn:()=>get<PedigreeResponse>(`/birds/${id}/pedigree?depth=${depth}`)});
 const {data:detail}=useQuery({queryKey:['bird',selected],queryFn:()=>get<BirdDetail>(`/birds/${selected}`),enabled:!!selected});
 const onExpand=useCallback(()=>setDepth(d=>Math.min(d+1,9)),[]);
 const {nodes,edges}=useMemo(()=>{
  if(!data)return {nodes:[] as Node[],edges:[] as Edge[]};
  const nodeIds=new Set(data.nodes.map(n=>n.id));const nodes:Node[]=data.nodes.map(b=>({id:b.id,type:'bird',position:{x:0,y:0},draggable:false,selectable:false,data:{bird:b,repeated:data.repeatedIds.includes(b.id),direction,onSelect:setSelected}}));
  const edges:Edge[]=[];
  for(const bird of data.nodes){for(const [key,parentId] of [['father',bird.fatherId],['mother',bird.motherId]] as const){if(parentId&&nodeIds.has(parentId))edges.push({id:`${bird.id}-${key}-${parentId}`,source:bird.id,target:parentId,type:'smoothstep',label:key==='father'?'♂':'♀',labelStyle:{fontSize:11,fill:'#76716C'},style:{stroke:'#77716a',strokeWidth:1.5},markerEnd:{type:MarkerType.ArrowClosed,width:10,height:10,color:'#77716a'}})}
   if(bird.hasHiddenAncestors&&depth<9){const moreId=`more-${bird.id}`;nodes.push({id:moreId,type:'more',position:{x:0,y:0},draggable:false,selectable:false,data:{direction,onExpand}});edges.push({id:`edge-${moreId}`,source:bird.id,target:moreId,type:'smoothstep',style:{stroke:'#FF5722',strokeWidth:2,strokeDasharray:'5 6'}})}
  }
  return {nodes:layoutTree(nodes,edges,direction),edges};
 },[data,direction,depth,onExpand]);
 return <div className="pedigree-wrapper"><div className="pedigree-toolbar"><div><strong>Family Tree</strong><span>{data?.nodes.length??0} known ancestors and focal birds · {depth} generations requested</span></div><div className="ped-actions"><button className="button button-outline button-sm" onClick={()=>setDirection(direction==='LR'?'TB':'LR')}>{direction==='LR'?<ArrowDownUp size={16}/>:<ArrowLeftRight size={16}/>} {direction==='LR'?'Vertical':'Horizontal'}</button><button className="button button-outline button-sm" disabled={depth<=1} onClick={()=>setDepth(d=>Math.max(1,d-1))}><Minus size={16}/> Collapse</button><button className="button button-dark button-sm" disabled={depth>=9} onClick={onExpand}><Plus size={16}/> Expand</button></div></div>
 <div className="pedigree-hint"><ChevronsRight size={15}/> Dotted branches mean additional ancestry exists. Click “More” to reveal another generation. Click a bird card for details. Pan the canvas or use zoom controls to explore; images are illustrative unless verified. Nodes cannot be dragged or edited here.</div>
 <div className={`flow-wrap ${direction==='TB'?'flow-wrap-vertical':''}`}>
  {isLoading?<Loading label="Drawing pedigree…"/>:error?<ErrorBlock error={error}/>:nodes.length?<ReactFlow key={`${id}-${depth}-${direction}`} nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={(instance)=>{const firstTwoGenerations=nodes.filter(n=>n.type==='bird'&&((n.data as unknown as CustomData).bird.generation<=1)).map(n=>({id:n.id}));requestAnimationFrame(()=>{void instance.fitView({nodes:firstTwoGenerations.length?firstTwoGenerations:[{id}],padding:0.13,maxZoom:0.95,duration:0});});}} minZoom={0.22} maxZoom={1.8} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} onNodeClick={(_event,node)=>{if(node.type==='bird')setSelected(node.id);}} proOptions={{hideAttribution:true}}><Background gap={30} size={1} color="#E7E1D6"/><Controls showInteractive={false} fitViewOptions={{padding:0.2,maxZoom:0.95}}/></ReactFlow>:<div className="empty-state">No ancestors recorded.</div>}
 </div>
 {selected&&<div className="ped-overlay" role="presentation" onClick={()=>setSelected(null)}><aside className="ped-detail-drawer" role="dialog" aria-modal="true" aria-label="Bird detail" onClick={e=>e.stopPropagation()}><div className="drawer-top"><strong>ANCESTOR RECORD</strong><button className="icon-button" aria-label="Close details" onClick={()=>setSelected(null)}><X size={19}/></button></div>{detail?<><div className="ped-drawer-hero"><BirdArtwork bird={detail} /></div><h2>{detail.name}</h2><span className="muted">{detail.ringNumber}</span><dl className="detail-list"><dt>Sex</dt><dd>{detail.sex}</dd><dt>Color</dt><dd>{detail.color||'Not recorded'}</dd><dt>Pattern</dt><dd>{detail.pattern||'Not recorded'}</dd><dt>Country</dt><dd>{detail.country||'Unknown'}</dd><dt>Region</dt><dd>{detail.region||'Unknown'}</dd><dt>Loft</dt><dd>{detail.loft||'Unknown'}</dd><dt>Father</dt><dd>{detail.father?.name||'Unknown'}</dd><dt>Mother</dt><dd>{detail.mother?.name||'Unknown'}</dd><dt>Source</dt><dd>{detail.sources?.map(s=>`${s.fileName} · page ${s.page}`).join(', ')||'Not recorded'}</dd></dl><h3>Notes</h3><p>{detail.notes||'No additional notes supplied.'}</p><div className="ped-drawer-links"><Link to={`/birds/${selected}`} className="button button-dark" onClick={()=>setSelected(null)}>Open complete article <ExternalLink size={16}/></Link><Link to={`/birds/${selected}/pedigree`} className="button button-outline" onClick={()=>setSelected(null)}>Explore this bird’s family tree <ChevronsRight size={16}/></Link></div></>:<Loading/>}</aside></div>}
 </div>;
}
