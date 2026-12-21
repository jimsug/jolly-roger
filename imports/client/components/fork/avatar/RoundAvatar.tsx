import styled from "styled-components";
import Avatar from "../../Avatar";

// An Avatar in a circle, as the call chip and viewer stacks show them
const RoundAvatar = styled(Avatar)`
  border-radius: 50%;
  overflow: hidden;
`;

export default RoundAvatar;
