import '../learn/learn.css';
import './conversation.css';
import ConversationClient from './conversation-client';
import {pageMetadata} from '@/lib/site-metadata';
export const metadata={...pageMetadata('Дохио → текст','Өөрийн хадгалсан гарын дохиог Монгол болон Англи текстэд хөрвүүлж ярилцаарай.','/conversation'),robots:{index:false,follow:true}};
export default function ConversationPage(){return <ConversationClient/>;}
