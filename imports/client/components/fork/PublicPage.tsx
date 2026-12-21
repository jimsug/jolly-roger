import type React from "react";
import Col from "react-bootstrap/Col";
import Container from "react-bootstrap/Container";
import Navbar from "react-bootstrap/Navbar";
import Row from "react-bootstrap/Row";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

/* Renders the same whether or not anyone is logged in */
const PublicPage = ({ children }: { children: React.ReactNode }) => {
  const { t } = useTranslation();

  return (
    <Container>
      <Navbar>
        <Link to="/">{t("publicPage.homeLink", "Jolly Roger")}</Link>
      </Navbar>
      <Row>
        <Col>{children}</Col>
      </Row>
    </Container>
  );
};

export default PublicPage;
