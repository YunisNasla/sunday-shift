import HomeForm from '@/components/HomeForm';
import TopBar from '@/components/TopBar';

export default function Home() {
  return (
    <>
      <TopBar />
      <main className="wrap">
        <div className="intro">
          <h1>One request. Five agents. A week of meals.</h1>
          <p>
            Describe your week. The Manager sets the targets, the Nutritionist, Chef and Shopper build the plan,
            and QA re-checks every number and sends work back until it passes. A run takes 15 to 45 minutes, and
            you can watch every handoff.
          </p>
        </div>
        <HomeForm />
        <p className="note">Leave out a number and the Manager uses a default: 5 days, lunch and dinner, 1,800 kcal, 120 g protein, $10 a day, 150 minutes of prep.</p>
      </main>
      <footer className="foot">
        <div className="wrap">Runs use your own Claude Code and Gemini CLI sign-ins. Calories, protein and prices are AI estimates.</div>
      </footer>
    </>
  );
}
