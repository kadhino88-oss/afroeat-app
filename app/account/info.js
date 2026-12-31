import React from 'react';
import InfoScreen from '../profile/info';
// Personal identity only: pro workspaces keep their business, delivery and
// administration dashboards. No client delivery address in these roles.
export default function PersonalAccountScreen(){return <InfoScreen clientOnly={false}/>;}
