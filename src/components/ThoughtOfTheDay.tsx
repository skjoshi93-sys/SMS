import React from 'react';
import { CleanTimeDateWidget } from './CleanTimeDateWidget';

interface ThoughtOfTheDayProps {
  className?: string;
  id?: string;
}

/**
 * Clean Time & Date Widget
 * Replacing legacy watch/date layout with modern two-block Clean Time & Date Widget.
 */
export const ThoughtOfTheDay: React.FC<ThoughtOfTheDayProps> = ({ className = '', id }) => {
  return <CleanTimeDateWidget className={className} id={id} />;
};

export { CleanTimeDateWidget };
export default ThoughtOfTheDay;


