import type { Meteor } from "meteor/meteor";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { HuntType } from "../../../../lib/models/Hunts";

// What the fork adds to ProfileList, passed as its one `fork` prop
export type ProfileListExtras = {
  // Replaces the default heading, "List of hunters"
  title?: ReactNode;
  // Shown after each hunter's name on a hunt's list (presence)
  renderUserExtras?: (user: Meteor.User) => ReactNode;
};

// The hunter's name as the row's link, so the rest of the row can hold links
// of its own (the presence badge's puzzle link)
export const ProfileNameLink = ({
  hunt,
  user,
  name,
}: {
  hunt?: HuntType;
  user: Meteor.User;
  name: string;
}) => (
  <Link
    to={hunt ? `/hunts/${hunt._id}/hunters/${user._id}` : `/users/${user._id}`}
  >
    {name}
  </Link>
);
