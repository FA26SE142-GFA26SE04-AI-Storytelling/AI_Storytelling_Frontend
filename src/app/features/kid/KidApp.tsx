'use client';
import '@/app/styles/features/kid/kid.css';
import '@/app/styles/features/kid/kidapp.css';
import ConnectedKidHome from './ConnectedKidHome';
import type { KidRoute } from '@/app/kid/kidRoute';
/** route: khu và truyện đang đọc, lấy từ đường dẫn /kid/... (layout giữ KidApp sống qua các lần đổi URL). */
export default function KidApp(props:{childId:number;onExit:()=>void;route:KidRoute}){return <ConnectedKidHome key={props.childId} {...props}/>;}
