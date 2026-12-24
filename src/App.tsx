import { lazy, Suspense } from "react";
import "./App.css";
import "./components/styles/Theme.css";

import { LoadingProvider } from "./context/LoadingProvider";

// Start both downloads right away instead of one after the other
const characterImport = import("./components/Character");
const mainImport = import("./components/MainContainer");
const CharacterModel = lazy(() => characterImport);
const MainContainer = lazy(() => mainImport);

const App = () => {
  return (
    <LoadingProvider>
      <Suspense>
        <MainContainer>
          <Suspense>
            <CharacterModel />
          </Suspense>
        </MainContainer>
      </Suspense>
    </LoadingProvider>
  );
};

export default App;
