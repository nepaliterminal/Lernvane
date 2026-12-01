import {Composition} from 'remotion';
import {CramlyLaunch} from './CramlyLaunch';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="CramlyLaunch"
      component={CramlyLaunch}
      durationInFrames={615}
      fps={30}
      width={1920}
      height={1080}
    />
  );
};
