import './learn.css';
import SignLearningClient from './sign-learning-client';

export const metadata = {
  title: 'MSL learning lab — Гарын тоглоом',
  description: 'Learn and contribute Mongolian Sign Language landmark sequences.'
};

export default function LearnPage() {
  return <SignLearningClient />;
}
