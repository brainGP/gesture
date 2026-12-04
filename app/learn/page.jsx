import './learn.css';
import SignLearningClient from './sign-learning-client';

export const metadata = {
  title: 'Learn — Handplay',
  description: 'Record your own gestures with Mongolian and English meanings.'
};

export default function LearnPage() {
  return <SignLearningClient />;
}
