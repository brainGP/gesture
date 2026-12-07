import './learn.css';
import SignLearningClient from './sign-learning-client';
import {pageMetadata} from '@/lib/site-metadata';

export const metadata = pageMetadata('Дохио заах', 'Камераар өөрийн дохиог бичиж, Монгол болон Англи утгатайгаар хадгалаарай.', '/learn');

export default function LearnPage() {
  return <SignLearningClient />;
}
